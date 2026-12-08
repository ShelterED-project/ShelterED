"""Повідомлення батьків з вчителями та адміністрацією школи.

Права перевіряються в момент запиту через «спільних дітей»: вчитель листується з батьками, у
яких хоча б одна активна дитина вчиться в його класі; адміністрація — з батьками дітей своєї
школи. Якщо дитина перейшла в інший клас, вчитель втрачає доступ до розмови (історія лишається).
Текст повідомлень не потрапляє в логи.
"""

import datetime as dt
import uuid
from collections import defaultdict
from dataclasses import dataclass

from sqlalchemy import ColumnElement, and_, exists, func, literal, or_, select, text
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.models.messages import Conversation, ConversationRead, Message
from app.models.school import ClassMembership, ParentChild, School, SchoolClass, User
from app.schemas.messages import (
    ChildRef,
    ContactsOut,
    ConversationOut,
    Counterpart,
    MessageIn,
    MessageOut,
    ParentContact,
    SchoolContact,
    TeacherContact,
)

# Хто бачить дітей батьків: вчитель (свої класи) або школа (адміністрація).
Scope = tuple[str, uuid.UUID]


@dataclass(frozen=True)
class Target:
    school_id: uuid.UUID
    parent_id: uuid.UUID
    kind: str
    teacher_id: uuid.UUID | None


def _not_found(what: str = "Conversation") -> AppError:
    return AppError("NOT_FOUND", f"{what} not found", status_code=404)


def _invalid(message: str) -> AppError:
    return AppError("VALIDATION_ERROR", message, status_code=422)


def _full_name(user: User) -> str:
    return f"{user.display_name} {user.last_name or ''}".strip()


def _staff_scope(user: User) -> Scope | None:
    if user.role == "teacher":
        return ("teacher", user.id)
    if user.role == "admin" and user.school_id is not None:
        return ("school", user.school_id)
    return None


def _conversation_scope(conv: Conversation) -> Scope:
    return ("teacher", conv.teacher_id) if conv.teacher_id else ("school", conv.school_id)


def _teacher_classes(teacher_id: uuid.UUID | ColumnElement) -> ColumnElement:
    return select(ClassMembership.class_id).where(
        ClassMembership.user_id == teacher_id, ClassMembership.member_role == "teacher"
    )


def _scope_filter(scope: Scope) -> ColumnElement[bool]:
    """Умова на дитину (`User` + її `ClassMembership` учня) для цього scope."""
    kind, owner = scope
    if kind == "teacher":
        return ClassMembership.class_id.in_(_teacher_classes(owner))
    return User.school_id == owner


async def _children_by_parent(
    session: AsyncSession, scope: Scope, parent_ids: list[uuid.UUID] | None = None
) -> dict[uuid.UUID, list[ChildRef]]:
    """Активні діти батьків, видимі в цьому scope, з назвою класу."""
    query = (
        select(ParentChild.parent_id, User, SchoolClass.name)
        .join(User, User.id == ParentChild.child_id)
        .outerjoin(
            ClassMembership,
            (ClassMembership.user_id == User.id) & (ClassMembership.member_role == "student"),
        )
        .outerjoin(SchoolClass, SchoolClass.id == ClassMembership.class_id)
        .where(User.is_active, _scope_filter(scope))
        .order_by(SchoolClass.name, User.last_name, User.display_name, User.id)
    )
    if parent_ids is not None:
        query = query.where(ParentChild.parent_id.in_(parent_ids))
    result: dict[uuid.UUID, list[ChildRef]] = defaultdict(list)
    for parent_id, child, class_name in await session.execute(query):
        result[parent_id].append(ChildRef(name=_full_name(child), class_name=class_name))
    return dict(result)


async def _has_shared_child(session: AsyncSession, parent_id: uuid.UUID, scope: Scope) -> bool:
    return bool(await _children_by_parent(session, scope, [parent_id]))


def _teacher_still_shares(teacher_id: uuid.UUID) -> ColumnElement[bool]:
    """SQL-умова для розмови: у батьків є активна дитина в класі вчителя."""
    child = User.__table__.alias("shared_child")
    member = ClassMembership.__table__.alias("shared_member")
    return exists(
        select(literal(1))
        .select_from(ParentChild)
        .join(child, child.c.id == ParentChild.child_id)
        .join(
            member,
            (member.c.user_id == child.c.id) & (member.c.member_role == "student"),
        )
        .where(
            ParentChild.parent_id == Conversation.parent_id,
            child.c.is_active,
            member.c.class_id.in_(_teacher_classes(teacher_id)),
        )
    )


def _visible(user: User) -> ColumnElement[bool]:
    """Розмови, які користувач бачить."""
    if user.role == "parent":
        return Conversation.parent_id == user.id
    if user.role == "teacher":
        return and_(
            Conversation.kind == "teacher",
            Conversation.teacher_id == user.id,
            _teacher_still_shares(user.id),
        )
    if user.role == "admin" and user.school_id is not None:
        return and_(Conversation.kind == "admin", Conversation.school_id == user.school_id)
    return literal(False)


def _unread_messages(user: User) -> ColumnElement[int]:
    """Корельований підзапит: кількість чужих повідомлень розмови після `last_read_at`."""
    # Явно з `Conversation` зовнішнього запиту: автокореляція вкладеного підзапиту бере лише
    # FROM найближчого (`Message`), і тоді `last_read` читав рядки всіх розмов користувача.
    last_read = (
        select(ConversationRead.last_read_at)
        .where(
            ConversationRead.conversation_id == Conversation.id,
            ConversationRead.user_id == user.id,
        )
        .correlate(Conversation)
        .scalar_subquery()
    )
    return (
        select(func.count())
        .select_from(Message)
        .where(
            Message.conversation_id == Conversation.id,
            Message.author_id != user.id,
            or_(last_read.is_(None), Message.created_at > last_read),
        )
        .scalar_subquery()
    )


def _message_out(message: Message, author: User, viewer: User) -> MessageOut:
    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        author_id=message.author_id,
        author_name=_full_name(author),
        author_role=author.role,  # type: ignore[arg-type]
        is_mine=message.author_id == viewer.id,
        body=message.body,
        created_at=message.created_at,
    )


async def get_conversation(
    session: AsyncSession, user: User, conversation_id: uuid.UUID
) -> Conversation:
    conv = await session.scalar(
        select(Conversation).where(Conversation.id == conversation_id, _visible(user))
    )
    if conv is None:
        raise _not_found()
    return conv


# ---------- відправка ----------


async def _resolve_target(session: AsyncSession, user: User, body: MessageIn) -> Target:
    if user.role == "parent":
        if body.parent_id is not None:
            raise _invalid("Parents write to a teacher_id or a school_id")
        if body.teacher_id is not None:
            teacher = await session.get(User, body.teacher_id)
            if (
                teacher is None
                or teacher.role != "teacher"
                or not teacher.is_active
                or teacher.school_id is None
                or not await _has_shared_child(session, user.id, ("teacher", teacher.id))
            ):
                raise _not_found("Recipient")
            return Target(teacher.school_id, user.id, "teacher", teacher.id)
        assert body.school_id is not None
        if not await _has_shared_child(session, user.id, ("school", body.school_id)):
            raise _not_found("Recipient")
        return Target(body.school_id, user.id, "admin", None)

    scope = _staff_scope(user)
    if body.parent_id is None or scope is None or user.school_id is None:
        raise _invalid("Teachers and admins write to a parent_id")
    parent = await session.get(User, body.parent_id)
    if (
        parent is None
        or parent.role != "parent"
        or not parent.is_active
        or not await _has_shared_child(session, parent.id, scope)
    ):
        raise _not_found("Recipient")
    if user.role == "teacher":
        return Target(user.school_id, parent.id, "teacher", user.id)
    return Target(user.school_id, parent.id, "admin", None)


async def find_replay(session: AsyncSession, user: User, body: MessageIn) -> MessageOut | None:
    """Повтор відправки з тим самим id: повертає збережене повідомлення (без ліміту й змін).
    Той самий id від іншого автора — 409."""
    existing = await session.get(Message, body.id, populate_existing=True)
    if existing is None:
        return None
    if existing.author_id != user.id:
        raise AppError("MESSAGE_ID_CONFLICT", "Message id is already used", status_code=409)
    return _message_out(existing, user, user)


async def _conversation_for(session: AsyncSession, target: Target) -> Conversation:
    """Знаходить або створює розмову. ON CONFLICT DO NOTHING за частинним унікальним індексом:
    дві одночасні перші відправки не створять двох розмов."""
    if target.kind == "teacher":
        conflict = {
            "index_elements": ["parent_id", "teacher_id"],
            "index_where": text("kind = 'teacher'"),
        }
        key = (Conversation.teacher_id == target.teacher_id) & (Conversation.kind == "teacher")
    else:
        conflict = {
            "index_elements": ["parent_id", "school_id"],
            "index_where": text("kind = 'admin'"),
        }
        key = (Conversation.school_id == target.school_id) & (Conversation.kind == "admin")
    await session.execute(
        pg_insert(Conversation)
        .values(
            id=uuid.uuid4(),
            school_id=target.school_id,
            parent_id=target.parent_id,
            kind=target.kind,
            teacher_id=target.teacher_id,
        )
        .on_conflict_do_nothing(**conflict)
    )
    conv = await session.scalar(
        select(Conversation).where(Conversation.parent_id == target.parent_id, key)
    )
    assert conv is not None
    return conv


async def _mark_read_at(
    session: AsyncSession, conversation_id: uuid.UUID, user_id: uuid.UUID, at: dt.datetime
) -> None:
    stmt = pg_insert(ConversationRead).values(
        conversation_id=conversation_id, user_id=user_id, last_read_at=at
    )
    await session.execute(
        stmt.on_conflict_do_update(
            index_elements=["conversation_id", "user_id"],
            set_={
                "last_read_at": func.greatest(
                    ConversationRead.last_read_at, stmt.excluded.last_read_at
                )
            },
        )
    )


async def send(session: AsyncSession, user: User, body: MessageIn) -> MessageOut:
    target = await _resolve_target(session, user, body)
    conv = await _conversation_for(session, target)
    created_at = await session.scalar(
        pg_insert(Message)
        .values(
            id=body.id,
            conversation_id=conv.id,
            author_id=user.id,
            body=body.body,
            # Реальний час, а не початок транзакції: порядок і «прочитано» рахуються за ним.
            created_at=func.clock_timestamp(),
        )
        .on_conflict_do_nothing(index_elements=["id"])
        .returning(Message.created_at)
    )
    if created_at is None:
        # Паралельний запит з тим самим id вставив повідомлення першим.
        replay = await find_replay(session, user, body)
        assert replay is not None
        await session.commit()
        return replay
    conv.last_message_at = created_at
    await _mark_read_at(session, conv.id, user.id, created_at)
    await session.commit()
    message = await session.get(Message, body.id)
    assert message is not None
    return _message_out(message, user, user)


# ---------- читання ----------


async def _users(session: AsyncSession, ids: set[uuid.UUID]) -> dict[uuid.UUID, User]:
    if not ids:
        return {}
    return {u.id: u for u in await session.scalars(select(User).where(User.id.in_(ids)))}


async def list_conversations(session: AsyncSession, user: User) -> list[ConversationOut]:
    unread = _unread_messages(user).label("unread")
    rows = (
        await session.execute(
            select(Conversation, unread)
            .where(_visible(user))
            .order_by(Conversation.last_message_at.desc(), Conversation.id)
        )
    ).all()
    if not rows:
        return []
    conv_ids = [conv.id for conv, _ in rows]

    last_messages = {
        m.conversation_id: m
        for m in await session.scalars(
            select(Message)
            .where(Message.conversation_id.in_(conv_ids))
            .ext(distinct_on(Message.conversation_id))
            .order_by(Message.conversation_id, Message.created_at.desc(), Message.id.desc())
        )
    }
    people = await _users(
        session,
        {m.author_id for m in last_messages.values()}
        | {conv.parent_id for conv, _ in rows}
        | {conv.teacher_id for conv, _ in rows if conv.teacher_id},
    )
    schools = {
        s.id: s
        for s in await session.scalars(
            select(School).where(School.id.in_({conv.school_id for conv, _ in rows}))
        )
    }

    if user.role == "parent":
        children = {
            conv.id: (await _children_by_parent(session, _conversation_scope(conv), [user.id])).get(
                user.id, []
            )
            for conv, _ in rows
        }
    else:
        scope = _staff_scope(user)
        by_parent = (
            await _children_by_parent(session, scope, [conv.parent_id for conv, _ in rows])
            if scope
            else {}
        )
        children = {conv.id: by_parent.get(conv.parent_id, []) for conv, _ in rows}

    result = []
    for conv, unread_count in rows:
        if user.role != "parent":
            parent = people[conv.parent_id]
            counterpart = Counterpart(kind="parent", id=parent.id, name=_full_name(parent))
        elif conv.teacher_id:
            teacher = people[conv.teacher_id]
            counterpart = Counterpart(kind="teacher", id=teacher.id, name=_full_name(teacher))
        else:
            counterpart = Counterpart(
                kind="school", id=conv.school_id, name=schools[conv.school_id].name
            )
        last = last_messages.get(conv.id)
        result.append(
            ConversationOut(
                id=conv.id,
                kind=conv.kind,  # type: ignore[arg-type]
                counterpart=counterpart,
                children=children[conv.id],
                last_message=_message_out(last, people[last.author_id], user) if last else None,
                last_message_at=conv.last_message_at,
                unread_count=unread_count,
            )
        )
    return result


async def list_messages(
    session: AsyncSession,
    user: User,
    conv: Conversation,
    before: dt.datetime | None,
    limit: int,
) -> list[MessageOut]:
    """Сторінка повідомлень від нових до старих."""
    query = select(Message).where(Message.conversation_id == conv.id)
    if before is not None:
        query = query.where(Message.created_at < before)
    messages = list(
        await session.scalars(
            query.order_by(Message.created_at.desc(), Message.id.desc()).limit(limit)
        )
    )
    authors = await _users(session, {m.author_id for m in messages})
    return [_message_out(m, authors[m.author_id], user) for m in messages]


async def mark_read(session: AsyncSession, user: User, conv: Conversation) -> None:
    now = await session.scalar(select(func.clock_timestamp()))
    assert now is not None
    await _mark_read_at(session, conv.id, user.id, now)
    await session.commit()


async def unread_conversations(session: AsyncSession, user: User) -> int:
    count = await session.scalar(
        select(func.count())
        .select_from(Conversation)
        .where(_visible(user), _unread_messages(user) > 0)
    )
    return count or 0


async def contacts(session: AsyncSession, user: User) -> ContactsOut:
    if user.role == "parent":
        return await _parent_contacts(session, user)
    scope = _staff_scope(user)
    if scope is None:
        return ContactsOut()
    by_parent = await _children_by_parent(session, scope)
    parents = await session.scalars(
        select(User).where(User.id.in_(by_parent), User.role == "parent", User.is_active)
    )
    items = [
        ParentContact(parent_id=p.id, name=_full_name(p), children=by_parent[p.id]) for p in parents
    ]
    items.sort(key=lambda c: (c.children[0].class_name or "", c.name))
    return ContactsOut(parents=items)


async def _parent_contacts(session: AsyncSession, parent: User) -> ContactsOut:
    """Вчителі класів дітей (з дітьми, яких вони вчать) і школи дітей."""
    teacher_member = ClassMembership.__table__.alias("teacher_member")
    teacher = User.__table__.alias("teacher")
    rows = await session.execute(
        select(teacher.c.id, User, SchoolClass.name)
        .select_from(ParentChild)
        .join(User, User.id == ParentChild.child_id)
        .join(
            ClassMembership,
            (ClassMembership.user_id == User.id) & (ClassMembership.member_role == "student"),
        )
        .join(SchoolClass, SchoolClass.id == ClassMembership.class_id)
        .join(
            teacher_member,
            (teacher_member.c.class_id == ClassMembership.class_id)
            & (teacher_member.c.member_role == "teacher"),
        )
        .join(teacher, (teacher.c.id == teacher_member.c.user_id) & teacher.c.is_active)
        .where(ParentChild.parent_id == parent.id, User.is_active)
        .order_by(SchoolClass.name, User.last_name, User.display_name)
    )
    children_of: dict[uuid.UUID, list[ChildRef]] = defaultdict(list)
    for teacher_id, child, class_name in rows:
        children_of[teacher_id].append(ChildRef(name=_full_name(child), class_name=class_name))
    teachers = await _users(session, set(children_of))
    teacher_items = sorted(
        (
            TeacherContact(teacher_id=t.id, name=_full_name(t), children=children_of[t.id])
            for t in teachers.values()
        ),
        key=lambda c: c.name,
    )

    school_ids = (
        select(User.school_id)
        .join(ParentChild, ParentChild.child_id == User.id)
        .where(ParentChild.parent_id == parent.id, User.is_active, User.school_id.is_not(None))
    )
    schools = await session.scalars(
        select(School).where(School.id.in_(school_ids)).order_by(School.name)
    )
    return ContactsOut(
        teachers=teacher_items,
        schools=[SchoolContact(school_id=s.id, name=s.name) for s in schools],
    )
