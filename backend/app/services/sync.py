"""Синхронізація подій з пристроїв (B9, контракт — docs/sync-protocol.md v1).

Прийом пакета: кожна подія — в окремій транзакції (commit після кожної), тож збій посеред
пакета не губить уже оброблені події, а повтор пакета дає для них `duplicate`. Ідемпотентність
тримає PK `sync_event.client_event_id` + `INSERT ... ON CONFLICT DO NOTHING`: паралельний
повтор чекає на транзакцію-переможця й отримує збережений результат.

Застосування (лише для прийнятих подій), правила конфліктів — розділ 5 протоколу:
- `module_progress` — максимум `progress_pct` (і найраніший `completed_at`);
- `test_attempt` — зараховується перша завершена спроба (за `completed_at` пристрою) у межах
  вікна тесту (B11), пізніші за дедлайн — `not_credited_late`, решта — `not_credited_repeat`;
  оцінює сервер за `answer_key`;
- `rollcall_status` — перемагає найпізніший `occurred_at`; якщо статус дитини у відкритій
  перекличці справді змінився — push батькам (B12.4, після commit, один на сесію за пакет);
- `survey_answer` — «Як ти зараз?»: значення йде лише в `wellbeing_answer` (одна відповідь
  на день за часом, виправленим на зсув годинника пакета; перемагає найпізніша), у журнал
  `sync_event` — порожній payload. Дата з майбутнього чи поза строком зберігання —
  `accepted`, але відповідь не записується.

Ретрансляція вчителем (локальний сервер укриття): пакет вчителя несе відмітки переклички
учнів його класів, `student_id` у кожній події. Подія записується як подія учня
(`user_id` = учень, `relayed_by` = вчитель, `source = 'local'`) з тими самими правилами
конфліктів і ідемпотентністю; інші типи — `relay_not_supported` (потрібен підписаний запис
учня, B10). Відхилена ретрансляція, де учня не перевірено (немає `student_id`, чужий клас,
невідома сесія, невалідний payload), у журнал не пишеться: рядок у журналі — лише за
перевіреним учнем; повтор однаково дає ту саму причину.

Стрічка змін: `change_seq`/`change_xid` ставить тригер (міграція 827ed8465b1b). Курсор —
пара (xid, seq): віддаються лише рядки транзакцій, старших за найстарішу ще активну
(`xid < pg_snapshot_xmin(pg_current_snapshot())`). Будь-яка транзакція, що закомітиться
пізніше, має xid >= цього xmin, тобто стоїть у стрічці після курсора — пропусків немає.
"""

import datetime as dt
import logging
import re
import uuid
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ValidationError
from sqlalchemy import and_, exists, func, literal, or_, select, text, tuple_, union_all, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import DataError, DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AppError
from app.models.lessons import Module, Question, Test
from app.models.packs import KnowledgePack, KnowledgePackLesson
from app.models.rollcall import RollCallSession, RollCallStatus
from app.models.school import ClassMembership, User
from app.models.sync import Attempt, ModuleProgress, SyncEvent
from app.schemas.sync import (
    PAYLOAD_MODELS,
    AttemptResultChange,
    ModuleProgressChange,
    ModuleProgressPayload,
    RollCallStatusChange,
    RollCallStatusPayload,
    SurveyAnswerPayload,
    SyncChangesOut,
    SyncEventIn,
    SyncEventResult,
    SyncEventsRequest,
    SyncEventsResponse,
    TestAttemptPayload,
)
from app.services import school as school_service
from app.services import wellbeing as wellbeing_service
from app.services.grading import is_correct
from app.workers.push import enqueue_push
from app.workers.stats import enqueue_recompute_student

logger = logging.getLogger(__name__)

# Питання тесту для оцінки: id, kind, answer_key, points.
QuestionRow = tuple[uuid.UUID, str, Any, int]


def _now() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


class Rejected(Exception):
    """Подію не прийнято з кодом причини з розділу 7 протоколу."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass
class Batch:
    """Спільне для всіх подій пакета: автор, час сервера, зсув годинника. Лише значення, не
    ORM-об'єкти: rollback після збою події робить їх простроченими."""

    # Відправник пакета (з JWT): учень або вчитель-ретранслятор.
    user_id: uuid.UUID
    received_at: dt.datetime
    clock_skew_ms: int
    suspicious_skew: bool
    threshold: dt.timedelta
    # Допуск для `session_closed` (SYNC_ROLLCALL_CLOSE_GRACE_S).
    close_grace: dt.timedelta = dt.timedelta(0)
    # Вчитель, якщо пакет — ретрансляція з локального сервера укриття; інакше None.
    relayed_by: uuid.UUID | None = None
    # Пояс школи учня — один раз на пакет, лише якщо в ньому є `survey_answer`.
    tz: ZoneInfo | None = None
    # Зміна статусу переклички поточної події (до commit):
    # (session_id, учень, статус до події, новий статус, event_id).
    staged_rollcall: tuple[uuid.UUID, uuid.UUID, str | None, str, uuid.UUID] | None = None
    # Після commit: (session_id, учень) -> (статус до пакета, останній статус, event_id). Push
    # батькам — лише якщо останній статус відрізняється від статусу до пакета (A→B→A не дає).
    rollcall_changes: dict[tuple[uuid.UUID, uuid.UUID], tuple[str | None, str, uuid.UUID]] = field(
        default_factory=dict
    )
    # Учні з прийнятими подіями (крім `survey_answer`) — перерахунок агрегатів після пакета.
    touched: set[uuid.UUID] = field(default_factory=set)
    # Події пакета, вже записані в журнал до його обробки (одним запитом, а не по запиту на
    # подію): id -> (автор, статус, причина). Записане паралельно пізніше ловить ON CONFLICT.
    stored: dict[uuid.UUID, tuple[uuid.UUID, str, str | None]] = field(default_factory=dict)
    # Кеш перевірок доступу на час пакета (події одного уроку йдуть пачкою):
    # ("module" | "test", id) -> урок, урок -> чи доступний учню.
    lesson_of: dict[tuple[str, uuid.UUID], uuid.UUID | None] = field(default_factory=dict)
    lesson_access: dict[uuid.UUID, bool] = field(default_factory=dict)
    # (клас переклички, учень) -> чи учень у ньому; клас -> чи вчитель-ретранслятор його веде;
    # тест -> питання для оцінювання (id, тип, ключ, бали).
    class_member: dict[tuple[uuid.UUID, uuid.UUID], bool] = field(default_factory=dict)
    teaches: dict[uuid.UUID, bool] = field(default_factory=dict)
    questions: dict[uuid.UUID, list[QuestionRow]] = field(default_factory=dict)


def _owner(batch: Batch, event: SyncEventIn) -> uuid.UUID:
    """Учень, чия це подія: при ретрансляції — `student_id`, інакше відправник."""
    if batch.relayed_by is not None and event.student_id is not None:
        return event.student_id
    return batch.user_id


def _result(event_id: uuid.UUID, status: str, reason: str | None = None) -> SyncEventResult:
    return SyncEventResult(client_event_id=event_id, status=status, reason=reason)  # type: ignore[arg-type]


# SQLSTATE класу 22 (помилка даних) і 23 (порушення обмеження): повтор дасть те саме.
_DATA_SQLSTATE_CLASSES = ("22", "23")


def _sqlstate(exc: BaseException) -> str | None:
    state = getattr(getattr(exc, "orig", None), "sqlstate", None)
    return state if isinstance(state, str) else None


def _is_data_error(exc: Exception) -> bool:
    """Детермінована помилка даних події (повтор пакета впаде так само) — на відміну від збою
    інфраструктури (з'єднання, таймаут, deadlock, невідома помилка), після якого подію треба
    повторити. Дубль сюди не потрапляє: його тримає `ON CONFLICT DO NOTHING`."""
    if isinstance(exc, (DataError, IntegrityError, ValueError, OverflowError)):
        return True
    state = _sqlstate(exc)
    return isinstance(exc, DBAPIError) and state is not None and state[:2] in _DATA_SQLSTATE_CLASSES


def _has_nul(value: Any) -> bool:
    """Символ U+0000 у рядку чи ключі: JSONB у PostgreSQL його не приймає."""
    if isinstance(value, str):
        return "\x00" in value
    if isinstance(value, dict):
        return any(_has_nul(k) or _has_nul(v) for k, v in value.items())
    if isinstance(value, list):
        return any(_has_nul(v) for v in value)
    return False


# ---------- доступ і застосування ----------


def _student_classes(student_id: uuid.UUID):
    return select(ClassMembership.class_id).where(
        ClassMembership.user_id == student_id, ClassMembership.member_role == "student"
    )


async def _student_has_lesson(
    session: AsyncSession, student_id: uuid.UUID, lesson_id: uuid.UUID
) -> bool:
    """Урок був у пакеті класу учня або прив'язаний до розкладу його класу. Пакет рахується
    теж: зміна розкладу після того, як учень пройшов урок офлайн, не має губити прогрес."""
    classes = _student_classes(student_id)
    in_pack = (
        select(KnowledgePackLesson.lesson_id)
        .join(KnowledgePack, KnowledgePack.id == KnowledgePackLesson.pack_id)
        .where(KnowledgePack.class_id.in_(classes), KnowledgePackLesson.lesson_id == lesson_id)
    )
    scheduled = school_service.scheduled_lessons()
    assigned = select(scheduled.c.lesson_id).where(
        scheduled.c.class_id.in_(classes), scheduled.c.lesson_id == lesson_id
    )
    return bool(await session.scalar(select(or_(exists(in_pack), exists(assigned)))))


# Публічне ім'я для інших доменів (ШІ-репетитор перевіряє доступ учня до уроку так само).
student_has_lesson = _student_has_lesson


async def _check_lesson_access(
    session: AsyncSession, batch: Batch, model: type[Module] | type[Test], entity_id: uuid.UUID
) -> None:
    """Модуль чи тест існує, а його урок доступний учню. Результати кешуються на пакет."""
    key = (model.__tablename__, entity_id)
    if key not in batch.lesson_of:
        batch.lesson_of[key] = await session.scalar(
            select(model.lesson_id).where(model.id == entity_id)
        )
    lesson_id = batch.lesson_of[key]
    if lesson_id is None:
        raise Rejected("unknown_entity")
    if lesson_id not in batch.lesson_access:
        batch.lesson_access[lesson_id] = await _student_has_lesson(
            session, batch.user_id, lesson_id
        )
    if not batch.lesson_access[lesson_id]:
        raise Rejected("forbidden")


async def _check_module_progress(
    session: AsyncSession, batch: Batch, payload: ModuleProgressPayload
) -> None:
    await _check_lesson_access(session, batch, Module, payload.module_id)


async def _apply_module_progress(
    session: AsyncSession,
    batch: Batch,
    event_id: uuid.UUID,
    occurred_at: dt.datetime,
    payload: ModuleProgressPayload,
) -> None:
    stmt = pg_insert(ModuleProgress).values(
        student_id=batch.user_id,
        module_id=payload.module_id,
        progress_pct=payload.progress_pct,
        completed_at_client=payload.completed_at,
        full_at=occurred_at if payload.progress_pct == 100 else None,
        last_event_id=event_id,
    )
    new = stmt.excluded
    cur = ModuleProgress.__table__.c
    # Рядок змінюється (і потрапляє в стрічку змін) лише якщо подія щось покращує.
    improves = or_(
        new.progress_pct > cur.progress_pct,
        and_(
            new.completed_at_client.is_not(None),
            or_(
                cur.completed_at_client.is_(None),
                new.completed_at_client < cur.completed_at_client,
            ),
        ),
        and_(new.full_at.is_not(None), or_(cur.full_at.is_(None), new.full_at < cur.full_at)),
    )
    await session.execute(
        stmt.on_conflict_do_update(
            index_elements=["student_id", "module_id"],
            set_={
                "progress_pct": func.greatest(cur.progress_pct, new.progress_pct),
                # LEAST ігнорує NULL: найраніше відоме завершення.
                "completed_at_client": func.least(cur.completed_at_client, new.completed_at_client),
                "full_at": func.least(cur.full_at, new.full_at),
                "last_event_id": new.last_event_id,
            },
            where=improves,
        )
    )


async def _check_test_attempt(
    session: AsyncSession, batch: Batch, payload: TestAttemptPayload
) -> None:
    await _check_lesson_access(session, batch, Test, payload.test_id)


async def _questions(session: AsyncSession, test_id: uuid.UUID) -> list[QuestionRow]:
    rows = await session.execute(
        select(Question.id, Question.kind, Question.answer_key, Question.points).where(
            Question.test_id == test_id
        )
    )
    return [tuple(r) for r in rows]  # type: ignore[misc]


async def grade(
    session: AsyncSession,
    test_id: uuid.UUID,
    answers: dict[Any, Any],
    cache: dict[uuid.UUID, list[QuestionRow]] | None = None,
) -> Decimal | None:
    """Відсоток балів (0..100, 2 знаки): питання зараховане лише повністю правильною
    відповіддю (`grading.is_correct`: множина варіантів, нормалізований текст, усі пари).
    Відповіді на питання не з цього тесту ігноруються. Тест без питань — None.
    `cache` — питання вже прочитаних тестів (на час пакета)."""
    if cache is None:
        questions = await _questions(session, test_id)
    else:
        if test_id not in cache:
            cache[test_id] = await _questions(session, test_id)
        questions = cache[test_id]
    total = earned = 0
    for qid, kind, key, points in questions:
        total += points
        if is_correct(kind, key, answers.get(qid)):
            earned += points
    if total == 0:
        return None
    return (Decimal(earned * 100) / Decimal(total)).quantize(Decimal("0.01"))


async def _lock_attempts(session: AsyncSession, student_id: uuid.UUID, test_id: uuid.UUID) -> None:
    """Спроби учня з тесту зараховуємо по черзі (до кінця транзакції події)."""
    await session.execute(
        select(
            func.pg_advisory_xact_lock(func.hashtextextended(f"attempt:{student_id}:{test_id}", 0))
        )
    )


async def lesson_completed_at(
    session: AsyncSession, student_id: uuid.UUID, lesson_id: uuid.UUID
) -> dt.datetime | None:
    """Момент завершення уроку учнем: `occurred_at` події, що довела останній модуль до 100%
    (найпізніший `full_at` модулів), якщо всі модулі уроку завершені; інакше None."""
    total, done, last = (
        await session.execute(
            select(
                func.count(Module.id),
                func.count(ModuleProgress.full_at),
                func.max(ModuleProgress.full_at),
            )
            .select_from(Module)
            .outerjoin(
                ModuleProgress,
                and_(
                    ModuleProgress.module_id == Module.id,
                    ModuleProgress.student_id == student_id,
                ),
            )
            .where(Module.lesson_id == lesson_id)
        )
    ).one()
    return last if total and done == total else None


async def _recredit(session: AsyncSession, student_id: uuid.UUID, test: Test) -> None:
    """Статуси всіх спроб учня з тесту як чиста функція від набору спроб і вікна (B11), тож
    порядок надходження подій не важливий. Зараховується перша завершена спроба за часом
    пристрою (рівність — менший `client_event_id`) у межах вікна: `completed_at` ≤ завершення
    уроку + `window_hours`. Пізніші за дедлайн — `not_credited_late`, решта —
    `not_credited_repeat`. Поки завершення уроку невідоме серверу (події модулів ще в дорозі),
    дедлайну немає; щойно воно стане відомим, перерахунок викликається знову. Викликати під
    `_lock_attempts`."""
    deadline = None
    if test.window_enabled and test.window_hours:
        completed = await lesson_completed_at(session, student_id, test.lesson_id)
        if completed is not None:
            deadline = completed + dt.timedelta(hours=test.window_hours)
    attempts = (
        await session.execute(
            select(Attempt.id, Attempt.completed_at_client, Attempt.credit_status)
            .where(Attempt.student_id == student_id, Attempt.test_id == test.id)
            .order_by(Attempt.completed_at_client, Attempt.client_event_id)
        )
    ).all()
    winner = next(
        (a.id for a in attempts if deadline is None or a.completed_at_client <= deadline), None
    )
    wanted = {
        a.id: "credited"
        if a.id == winner
        else "not_credited_late"
        if deadline is not None and a.completed_at_client > deadline
        else "not_credited_repeat"
        for a in attempts
    }
    changed = [a for a in attempts if a.credit_status != wanted[a.id]]
    # Спершу знімаємо зарахування, потім ставимо: частковий UNIQUE на зараховану спробу.
    for a in sorted(changed, key=lambda a: wanted[a.id] == "credited"):
        await session.execute(
            update(Attempt).where(Attempt.id == a.id).values(credit_status=wanted[a.id])
        )


async def regrade_test(session: AsyncSession, test_id: uuid.UUID) -> list[uuid.UUID]:
    """Вчитель змінив вікно тесту, ключ чи бали питань: переоцінити всі спроби тесту й
    перерахувати їхнє зарахування (`_recredit`). Ідемпотентно (лише змінені рядки оновлюються
    й потрапляють у стрічку змін); commit на кожного учня. Повертає учнів зі спробами."""
    test = await session.get(Test, test_id)
    if test is None:
        return []
    students = list(
        await session.scalars(
            select(Attempt.student_id)
            .where(Attempt.test_id == test_id)
            .distinct()
            .order_by(Attempt.student_id)
        )
    )
    for student_id in students:
        await _lock_attempts(session, student_id, test_id)
        rows = await session.execute(
            select(Attempt.id, Attempt.answers, Attempt.score).where(
                Attempt.student_id == student_id, Attempt.test_id == test_id
            )
        )
        for attempt_id, answers, score in rows.all():
            parsed = {uuid.UUID(k): v for k, v in (answers or {}).items()}
            new_score = await grade(session, test_id, parsed)
            if new_score != score:
                await session.execute(
                    update(Attempt).where(Attempt.id == attempt_id).values(score=new_score)
                )
        await _recredit(session, student_id, test)
        await session.commit()
    return students


async def _recredit_window_tests(
    session: AsyncSession, student_id: uuid.UUID, module_id: uuid.UUID
) -> None:
    """Модуль завершено: могло стати відомим завершення уроку — перерахувати тести з вікном."""
    tests = (
        await session.scalars(
            select(Test)
            .join(Module, Module.lesson_id == Test.lesson_id)
            .where(Module.id == module_id, Test.window_enabled)
            .order_by(Test.id)
        )
    ).all()
    for test in tests:
        await _lock_attempts(session, student_id, test.id)
        await _recredit(session, student_id, test)


async def _apply_test_attempt(
    session: AsyncSession,
    batch: Batch,
    event_id: uuid.UUID,
    payload: TestAttemptPayload,
    suspicious: bool,
) -> None:
    student_id = batch.user_id
    await _lock_attempts(session, student_id, payload.test_id)
    test = await session.get(Test, payload.test_id)
    assert test is not None  # перевірено в _check_test_attempt
    # Спроба зберігається завжди (і поза вікном); статус ставить _recredit.
    session.add(
        Attempt(
            client_event_id=event_id,
            student_id=student_id,
            test_id=payload.test_id,
            answers={str(k): v for k, v in payload.answers.items()},
            completed_at_client=payload.completed_at,
            received_at=batch.received_at,
            score=await grade(session, payload.test_id, payload.answers, batch.questions),
            credit_status="not_credited_repeat",
            is_suspicious=suspicious,
        )
    )
    await session.flush()
    await _recredit(session, student_id, test)


async def _is_member(
    session: AsyncSession, class_id: uuid.UUID, user_id: uuid.UUID, member_role: str
) -> bool:
    return (
        await session.scalar(
            select(ClassMembership.user_id).where(
                ClassMembership.class_id == class_id,
                ClassMembership.user_id == user_id,
                ClassMembership.member_role == member_role,
            )
        )
        is not None
    )


async def _check_rollcall(
    session: AsyncSession,
    batch: Batch,
    student_id: uuid.UUID,
    occurred_at: dt.datetime,
    payload: RollCallStatusPayload,
) -> None:
    """Перекличка класу учня; при ретрансляції ще й клас, який веде вчитель-відправник.
    Без `session_id` — сесія класу учня, відкрита на момент відмітки (підставляється в payload)."""
    if payload.session_id is None:
        payload.session_id = await _session_at(session, batch, student_id, occurred_at)
    rc = await session.get(RollCallSession, payload.session_id)
    if rc is None:
        raise Rejected("unknown_entity")
    if batch.relayed_by is not None:
        if rc.class_id not in batch.teaches:
            batch.teaches[rc.class_id] = await _is_member(
                session, rc.class_id, batch.relayed_by, "teacher"
            )
        if not batch.teaches[rc.class_id]:
            raise Rejected("forbidden")
    key = (rc.class_id, student_id)
    if key not in batch.class_member:
        batch.class_member[key] = await _is_member(session, rc.class_id, student_id, "student")
    if not batch.class_member[key]:
        raise Rejected("forbidden")
    if rc.closed_at is not None and _after_close(batch, occurred_at, rc.closed_at):
        raise Rejected("session_closed")


async def _session_at(
    session: AsyncSession, batch: Batch, student_id: uuid.UUID, occurred_at: dt.datetime
) -> uuid.UUID:
    """Перекличка класу учня, що йшла в момент відмітки: відкрита не пізніше за неї (з допуском
    на годинник пристрою) і не закрита до неї (`_after_close`). Кілька — найпізніша. Немає —
    `no_session`: учень відмітився, коли переклички не було."""
    corrected = occurred_at + dt.timedelta(milliseconds=batch.clock_skew_ms)
    latest = max(occurred_at, corrected) + batch.close_grace
    rows = (
        await session.execute(
            select(RollCallSession.id, RollCallSession.closed_at)
            .join(
                ClassMembership,
                and_(
                    ClassMembership.class_id == RollCallSession.class_id,
                    ClassMembership.user_id == student_id,
                    ClassMembership.member_role == "student",
                ),
            )
            .where(RollCallSession.opened_at <= latest)
            .order_by(RollCallSession.opened_at.desc())
            .limit(5)
        )
    ).all()
    for session_id, closed_at in rows:
        if closed_at is None or not _after_close(batch, occurred_at, closed_at):
            return session_id
    raise Rejected("no_session")


def _after_close(batch: Batch, occurred_at: dt.datetime, closed_at: dt.datetime) -> bool:
    """Відмітка точно пізніша за закриття переклички. `occurred_at` — годинник пристрою, тож
    порівнюємо й час, виправлений на зсув пакета (`occurred_at + clock_skew`, де
    `clock_skew = received_at - sent_at`), і беремо раніший із двох плюс допуск: справжню
    відмітку краще прийняти зайвий раз, ніж загубити через годинник телефона."""
    corrected = occurred_at + dt.timedelta(milliseconds=batch.clock_skew_ms)
    return min(occurred_at, corrected) > closed_at + batch.close_grace


async def _apply_rollcall(
    session: AsyncSession,
    batch: Batch,
    student_id: uuid.UUID,
    event_id: uuid.UUID,
    occurred_at: dt.datetime,
    payload: RollCallStatusPayload,
) -> tuple[str | None, str] | None:
    """Повертає (статус до, статус після), якщо статус дитини у відкритій перекличці справді
    змінився (для push батькам), інакше None. Відмітки учня в сесії серіалізуються advisory
    lock-ом до кінця транзакції події, тож попередній статус, прочитаний тут, точний і для
    паралельних пакетів."""
    await session.execute(
        select(
            func.pg_advisory_xact_lock(
                func.hashtextextended(f"rollcall:{payload.session_id}:{student_id}", 0)
            )
        )
    )
    before = await session.scalar(
        select(RollCallStatus.status).where(
            RollCallStatus.session_id == payload.session_id,
            RollCallStatus.student_id == student_id,
        )
    )
    stmt = pg_insert(RollCallStatus).values(
        session_id=payload.session_id,
        student_id=student_id,
        status=payload.status,
        occurred_at=occurred_at,
        received_at=batch.received_at,
        last_event_id=event_id,
    )
    new = stmt.excluded
    cur = RollCallStatus.__table__.c
    after = await session.scalar(
        stmt.on_conflict_do_update(
            index_elements=["session_id", "student_id"],
            set_={
                "status": new.status,
                "occurred_at": new.occurred_at,
                "received_at": new.received_at,
                "last_event_id": new.last_event_id,
            },
            # Найпізніший occurred_at; рівний час — більший id події (детерміновано).
            where=tuple_(new.occurred_at, new.last_event_id)
            > tuple_(cur.occurred_at, cur.last_event_id),
        ).returning(RollCallStatus.status)
    )
    if after is None or after == before:
        return None
    rc = await session.get(RollCallSession, payload.session_id)
    return (before, after) if rc is not None and rc.closed_at is None else None


# ---------- прийом пакета ----------


async def _stored_result(
    session: AsyncSession, owner: uuid.UUID, event_id: uuid.UUID
) -> SyncEventResult | None:
    """Результат для вже записаної події: прийнята → `duplicate`, відхилена → та сама причина.
    Чужий id (інший учень) — `forbidden`, нічого не розкриваючи й не перезаписуючи. Відмітка,
    що прийшла і напряму від учня, і через локальний сервер, — `duplicate` в обох каналах."""
    row = (
        await session.execute(
            select(SyncEvent.user_id, SyncEvent.status, SyncEvent.reject_reason).where(
                SyncEvent.client_event_id == event_id
            )
        )
    ).first()
    if row is None:
        return None
    return _stored_row_result(owner, event_id, (row.user_id, row.status, row.reject_reason))


def _stored_row_result(
    owner: uuid.UUID, event_id: uuid.UUID, row: tuple[uuid.UUID, str, str | None]
) -> SyncEventResult:
    user_id, status, reject_reason = row
    if user_id != owner:
        return _result(event_id, "rejected", "forbidden")
    if status == "rejected":
        return _result(event_id, "rejected", reject_reason)
    return _result(event_id, "duplicate")


async def _insert_event(
    session: AsyncSession,
    batch: Batch,
    owner: uuid.UUID,
    event: SyncEventIn,
    occurred_at: dt.datetime,
    suspicious: bool,
    payload: dict[str, Any],
    reason: str | None,
) -> SyncEventResult | None:
    """Запис у журнал `sync_event`. None — записали ми; інакше подію вже записав паралельний
    запит з тим самим id (ми дочекалися його commit) — повертаємо його результат."""
    inserted = await session.scalar(
        pg_insert(SyncEvent)
        .values(
            client_event_id=event.client_event_id,
            type=event.type,
            user_id=owner,
            device_id=event.device_id,
            occurred_at=occurred_at,
            received_at=batch.received_at,
            clock_skew_ms=batch.clock_skew_ms,
            is_suspicious=suspicious,
            source="online" if batch.relayed_by is None else "local",
            relayed_by=batch.relayed_by,
            payload=payload,
            status="rejected" if reason else "accepted",
            reject_reason=reason,
        )
        .on_conflict_do_nothing(index_elements=["client_event_id"])
        .returning(SyncEvent.client_event_id)
    )
    if inserted is not None:
        return None
    stored = await _stored_result(session, owner, event.client_event_id)
    assert stored is not None
    return stored


async def _reject_after_data_error(
    session: AsyncSession, batch: Batch, event: SyncEventIn
) -> SyncEventResult:
    """Подія впала на детермінованій помилці даних (уже після rollback): записуємо `rejected`
    / `invalid_payload` без payload, щоб повтор дав той самий результат, а не 500 назавжди.
    Ретрансляцію не записуємо (учня тут не перевірено): повтор упаде так само."""
    owner = _owner(batch, event)
    stored = await _stored_result(session, owner, event.client_event_id)
    if stored is not None:
        return stored
    if batch.relayed_by is not None:
        return _result(event.client_event_id, "rejected", "invalid_payload")
    occurred_at = event.occurred_at.astimezone(dt.UTC)
    suspicious = batch.suspicious_skew or occurred_at > batch.received_at + batch.threshold
    stored = await _insert_event(
        session, batch, owner, event, occurred_at, suspicious, {}, "invalid_payload"
    )
    return stored or _result(event.client_event_id, "rejected", "invalid_payload")


async def _process_event(
    session: AsyncSession, batch: Batch, event: SyncEventIn
) -> SyncEventResult:
    relay = batch.relayed_by is not None
    if relay and event.student_id is None:
        return _result(event.client_event_id, "rejected", "student_id_required")
    if not relay and event.student_id not in (None, batch.user_id):
        # Учень надсилає лише свої події; детерміновано й без запису.
        return _result(event.client_event_id, "rejected", "forbidden")
    owner = _owner(batch, event)
    row = batch.stored.get(event.client_event_id)
    if row is not None:
        return _stored_row_result(owner, event.client_event_id, row)
    model = PAYLOAD_MODELS.get(event.type)
    if model is None:
        # CHECK у БД не дає записати невідомий тип; результат детермінований і без запису.
        return _result(event.client_event_id, "rejected", "unknown_type")
    if relay and model is not RollCallStatusPayload:
        # Інші типи потребують підписаного запису учня (B10); без запису в журнал.
        return _result(event.client_event_id, "rejected", "relay_not_supported")

    try:
        occurred_at = event.occurred_at.astimezone(dt.UTC)
    except OverflowError:
        # Час пристрою поза межами datetime в UTC: без коректного часу подію не записати, тож
        # (як unknown_type) лише детермінована відповідь — повтор дасть той самий результат.
        return _result(event.client_event_id, "rejected", "invalid_payload")
    suspicious = batch.suspicious_skew or occurred_at > batch.received_at + batch.threshold
    reason: str | None = None
    payload: BaseModel | None = None
    # У журнал іде перевірений payload (нормалізований схемою), а не сирий; невалідний — `{}`.
    stored_payload: dict[str, Any] = {}
    try:
        payload = model.model_validate(event.payload)
        # Значення «Як ти зараз?» у журнал подій не потрапляє (окреме сховище з обмеженим
        # доступом і строком зберігання).
        stored_payload = (
            {} if isinstance(payload, SurveyAnswerPayload) else payload.model_dump(mode="json")
        )
    except ValidationError:
        payload = None
    if payload is None or _has_nul(stored_payload):
        payload, stored_payload, reason = None, {}, "invalid_payload"
    try:
        if isinstance(payload, ModuleProgressPayload):
            await _check_module_progress(session, batch, payload)
        elif isinstance(payload, TestAttemptPayload):
            await _check_test_attempt(session, batch, payload)
        elif isinstance(payload, RollCallStatusPayload):
            await _check_rollcall(session, batch, owner, occurred_at, payload)
            # Сесія могла бути підставлена сервером: у журнал — уже з нею.
            stored_payload = payload.model_dump(mode="json")
    except Rejected as exc:
        reason = exc.reason
    if relay and reason is not None and reason != "session_closed":
        # Учня не перевірено (див. docstring модуля): відповідь без запису в журнал.
        return _result(event.client_event_id, "rejected", reason)

    stored = await _insert_event(
        session, batch, owner, event, occurred_at, suspicious, stored_payload, reason
    )
    if stored is not None:
        return stored
    if reason:
        return _result(event.client_event_id, "rejected", reason)

    if isinstance(payload, ModuleProgressPayload):
        await _apply_module_progress(session, batch, event.client_event_id, occurred_at, payload)
        if payload.progress_pct == 100:
            await _recredit_window_tests(session, batch.user_id, payload.module_id)
    elif isinstance(payload, TestAttemptPayload):
        await _apply_test_attempt(session, batch, event.client_event_id, payload, suspicious)
    elif isinstance(payload, RollCallStatusPayload):
        change = await _apply_rollcall(
            session, batch, owner, event.client_event_id, occurred_at, payload
        )
        if change is not None:
            before, after = change
            batch.staged_rollcall = (
                payload.session_id,
                owner,
                before,
                after,
                event.client_event_id,
            )
    elif isinstance(payload, SurveyAnswerPayload):
        # Дата відповіді — за часом, виправленим на зсув годинника пакета (як у `_after_close`):
        # пристрій із неправильною датою не «переносить» відповідь на інший день.
        try:
            corrected = occurred_at + dt.timedelta(milliseconds=batch.clock_skew_ms)
        except OverflowError:
            corrected = None
        if corrected is not None and batch.tz is not None:
            await wellbeing_service.apply_answer(
                session,
                batch.user_id,
                event.client_event_id,
                corrected,
                payload.value,
                batch.tz,
                batch.received_at,
            )
    return _result(event.client_event_id, "accepted")


async def receive_events(
    session: AsyncSession,
    user: User,
    body: SyncEventsRequest,
    settings: Settings,
    now: dt.datetime | None = None,
) -> SyncEventsResponse:
    """`POST /sync/events`. Результати — у порядку подій у запиті; обробка — за `occurred_at`."""
    if user.role not in ("student", "teacher"):
        # Роутер уже пускає лише учня й вчителя; тут — на випадок іншого виклику сервісу.
        raise AppError("FORBIDDEN", "Insufficient permissions", status_code=403)
    received_at = now or _now()
    threshold = dt.timedelta(seconds=settings.sync_suspicious_skew_s)
    skew = received_at - body.sent_at
    batch = Batch(
        user_id=user.id,
        received_at=received_at,
        clock_skew_ms=int(skew / dt.timedelta(milliseconds=1)),
        suspicious_skew=abs(skew) > threshold,
        threshold=threshold,
        close_grace=dt.timedelta(seconds=settings.sync_rollcall_close_grace_s),
        relayed_by=user.id if user.role == "teacher" else None,
    )
    if batch.relayed_by is None and any(e.type == "survey_answer" for e in body.events):
        batch.tz = await school_service.school_tz(session, user.school_id)

    results: list[SyncEventResult | None] = [None] * len(body.events)
    first: dict[uuid.UUID, int] = {}
    for i, event in enumerate(body.events):
        if event.client_event_id in first:
            results[i] = _result(event.client_event_id, "duplicate")
        else:
            first[event.client_event_id] = i
    order = sorted(first.values(), key=lambda i: (body.events[i].occurred_at, i))
    # Повтор пакета після обриву — звичайна справа: уже записані події одним запитом.
    known = await session.execute(
        select(
            SyncEvent.client_event_id, SyncEvent.user_id, SyncEvent.status, SyncEvent.reject_reason
        ).where(SyncEvent.client_event_id.in_(list(first)))
    )
    batch.stored = {r.client_event_id: (r.user_id, r.status, r.reject_reason) for r in known}

    failed = 0
    for i in order:
        event = body.events[i]
        batch.staged_rollcall = None
        try:
            result = results[i] = await _process_event(session, batch, event)
            await session.commit()
            if result.status == "accepted" and event.type != "survey_answer":
                batch.touched.add(_owner(batch, event))
            if batch.staged_rollcall is not None:
                session_id, student_id, before, status, event_id = batch.staged_rollcall
                # Статус до пакета — від першої зміни в пакеті.
                key = (session_id, student_id)
                first_before = batch.rollcall_changes.get(key, (before,))[0]
                batch.rollcall_changes[key] = (first_before, status, event_id)
        except Exception as exc:
            await session.rollback()
            if _is_data_error(exc):
                # Детермінована помилка даних: повтор впав би так само, і 500 блокував би outbox
                # назавжди. Подія — `rejected`/`invalid_payload`. Текст помилки може містити
                # значення payload, тож у лог — лише тип і SQLSTATE.
                logger.error(
                    "Sync event rejected after data error (type=%s, error=%s, sqlstate=%s)",
                    event.type,
                    type(exc).__name__,
                    _sqlstate(exc),
                )
                try:
                    results[i] = await _reject_after_data_error(session, batch, event)
                    await session.commit()
                    continue
                except Exception:
                    await session.rollback()
            # Інфраструктурна помилка (не правило протоколу): лише ця подія відкочується,
            # решта пакета обробляється; відповідь 500 — клієнт повторить пакет і отримає
            # `duplicate` для вже записаних подій. Payload у лог не пишемо.
            failed += 1
            logger.exception("Sync event processing failed (type=%s)", event.type)
    for student_id in sorted(batch.touched):
        # Агрегати кабінетів (B14) — після commit подій; помилка брокера не ламає прийом.
        # «Як ти зараз?» в агрегати не входить, тож пакет лише з ним перерахунку не ставить.
        await enqueue_recompute_student(student_id)
    for (session_id, student_id), (before, status, event_id) in batch.rollcall_changes.items():
        if status == before:
            continue  # A→B→A в одному пакеті: для батьків нічого не змінилося
        # Батькам цієї дитини (B12.4): лише id і код статусу. Ключ — id події: повтор задачі
        # не надсилає вдруге, а наступна зміна статусу — окреме повідомлення.
        await enqueue_push(
            "rollcall_status",
            student_id=student_id,
            session_id=session_id,
            status=status,
            key=f"rollcall_status:{event_id}",
        )
    if failed:
        raise AppError(
            "INTERNAL_ERROR",
            "Some events were not processed; retry the batch",
            500,
            details={"failed": failed},
        )

    final = [r for r in results if r is not None]
    counts = {s: sum(r.status == s for r in final) for s in ("accepted", "duplicate", "rejected")}
    logger.info("Sync batch: %d events, %s, skew_ms=%d", len(final), counts, batch.clock_skew_ms)
    return SyncEventsResponse(results=final, server_time=_now())


# ---------- стрічка змін ----------


def _bad_cursor() -> AppError:
    return AppError("INVALID_CURSOR", "Invalid sync cursor", status_code=422)


# Лише ASCII-цифри (`str.isdigit()` пропускає '²' тощо) і в межах bigint.
_CURSOR_RE = re.compile(r"^([0-9]{1,19})\.([0-9]{1,19})$")
_BIGINT_MAX = 2**63 - 1


def parse_cursor(cursor: str | None) -> tuple[int, int]:
    """Курсор `"<xid>.<seq>"` (для клієнта непрозорий). Без курсора — з початку."""
    if not cursor:
        return (0, 0)
    match = _CURSOR_RE.fullmatch(cursor)
    if match is None:
        raise _bad_cursor()
    xid, seq = int(match[1]), int(match[2])
    if xid > _BIGINT_MAX or seq > _BIGINT_MAX:
        raise _bad_cursor()
    return (xid, seq)


async def changes(
    session: AsyncSession, student: User, cursor: str | None, limit: int
) -> SyncChangesOut:
    """`GET /sync/changes`: актуальний стан змінених рядків учня після курсора, у порядку
    (change_xid, change_seq), лише з точно закомічених транзакцій."""
    after = parse_cursor(cursor)
    a, m, r = Attempt.__table__.c, ModuleProgress.__table__.c, RollCallStatus.__table__.c
    null_uuid = literal(None).cast(a.test_id.type)
    null_ts = literal(None).cast(r.occurred_at.type)
    null_text = literal(None).cast(r.status.type)

    def part(kind, c, cols):
        return select(
            literal(kind).label("kind"),
            c.change_xid.label("xid"),
            c.change_seq.label("seq"),
            *cols,
        ).where(
            c.student_id == student.id,
            tuple_(c.change_xid, c.change_seq) > tuple_(literal(after[0]), literal(after[1])),
            c.change_xid < text("pg_snapshot_xmin(pg_current_snapshot())::text::bigint"),
        )

    query = union_all(
        part(
            "attempt_result",
            a,
            [
                a.client_event_id.label("ref_id"),
                a.test_id.label("entity_id"),
                a.credit_status.label("state"),
                a.score.label("score"),
                a.is_suspicious.label("flag"),
                null_ts.label("at"),
                literal(None).cast(m.progress_pct.type).label("pct"),
            ],
        ),
        part(
            "module_progress",
            m,
            [
                null_uuid.label("ref_id"),
                m.module_id.label("entity_id"),
                null_text.label("state"),
                literal(None).cast(a.score.type).label("score"),
                literal(None).cast(a.is_suspicious.type).label("flag"),
                m.completed_at_client.label("at"),
                m.progress_pct.label("pct"),
            ],
        ),
        part(
            "rollcall_status",
            r,
            [
                null_uuid.label("ref_id"),
                r.session_id.label("entity_id"),
                r.status.label("state"),
                literal(None).cast(a.score.type).label("score"),
                literal(None).cast(a.is_suspicious.type).label("flag"),
                r.occurred_at.label("at"),
                literal(None).cast(m.progress_pct.type).label("pct"),
            ],
        ),
    ).subquery()
    rows = (
        await session.execute(select(query).order_by(query.c.xid, query.c.seq).limit(limit + 1))
    ).all()
    has_more = len(rows) > limit
    rows = rows[:limit]

    items: list[Any] = []
    for row in rows:
        if row.kind == "attempt_result":
            items.append(
                AttemptResultChange(
                    kind="attempt_result",
                    client_event_id=row.ref_id,
                    test_id=row.entity_id,
                    credit_status=row.state,
                    score=None if row.score is None else float(row.score),
                    is_suspicious=row.flag,
                )
            )
        elif row.kind == "module_progress":
            items.append(
                ModuleProgressChange(
                    kind="module_progress",
                    module_id=row.entity_id,
                    progress_pct=row.pct,
                    completed_at=row.at,
                )
            )
        else:
            items.append(
                RollCallStatusChange(
                    kind="rollcall_status",
                    session_id=row.entity_id,
                    status=row.state,
                    occurred_at=row.at,
                )
            )
    last = (rows[-1].xid, rows[-1].seq) if rows else after
    return SyncChangesOut(changes=items, next_cursor=f"{last[0]}.{last[1]}", has_more=has_more)
