"""Публікація задач із `task_outbox` (beat кожні 30 с, черга `default`).

Рядок з'являється, коли `enqueue` не зміг поставити задачу (брокер недоступний). Задача
бере неопубліковані рядки (`FOR UPDATE SKIP LOCKED`: паралельний запуск не публікує ті самі),
публікує по черзі й ставить `sent_at`. Перша помилка брокера зупиняє прохід (`attempts` + 1),
решту добере наступний запуск. Подвійна публікація (збій між публікацією й commit) безпечна:
усі задачі ідемпотентні (push дедуплікується за ключем).
"""

import asyncio
import datetime as dt
import logging

from sqlalchemy import select

from app.core.db import standalone_session
from app.models.outbox import TaskOutbox
from app.workers import celery_app as celery_module
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)

FLUSH_BATCH = 100
# Запасна перевірка БД без позначки: позначку не вдається поставити саме тоді, коли Redis
# лежить (через це задача й потрапила в outbox), а перестворений Redis її втрачає.
OUTBOX_CHECKED_KEY = "outbox:checked"
OUTBOX_RECHECK_S = 600


def _pending() -> bool:
    """Чи треба йти в БД: є позначка або давно не перевіряли. Redis недоступний — так."""
    from app.workers.redis_client import redis_client

    try:
        r = redis_client()
        return bool(r.exists(celery_module.OUTBOX_PENDING_KEY)) or not r.exists(OUTBOX_CHECKED_KEY)
    except Exception:
        return True


async def _flush(batch_size: int = FLUSH_BATCH) -> int:
    # Без позначки в БД не ходимо: інакше запит кожні 30 с не дає Neon засинати.
    if not _pending():
        return 0
    _clear_pending()
    sent = 0
    left = True
    try:
        async with standalone_session() as session:
            rows = list(
                await session.scalars(
                    select(TaskOutbox)
                    .where(TaskOutbox.sent_at.is_(None))
                    .order_by(TaskOutbox.created_at)
                    .limit(batch_size)
                    .with_for_update(skip_locked=True)
                )
            )
            for row in rows:
                try:
                    celery_module._send(row.task_name, row.args, row.queue, {})
                except Exception:
                    row.attempts += 1
                    logger.exception("Outbox task %s still cannot be published", row.task_name)
                    break
                row.sent_at = dt.datetime.now(dt.UTC)
                sent += 1
            else:
                left = len(rows) == batch_size
            await session.commit()
    except Exception:
        # БД недоступна: позначку повертаємо, наступний запуск спробує знову.
        celery_module.mark_outbox_pending()
        raise
    _mark_checked()
    if left:
        # Помилка брокера чи повна пачка: лишилось що публікувати — наступний запуск добере.
        celery_module.mark_outbox_pending()
    return sent


def _clear_pending() -> None:
    from app.workers.redis_client import redis_client

    try:
        redis_client().delete(celery_module.OUTBOX_PENDING_KEY)
    except Exception:
        logger.warning("Cannot clear outbox pending mark in Redis")


def _mark_checked() -> None:
    """БД щойно перевірена: наступна запасна перевірка — через `OUTBOX_RECHECK_S`."""
    from app.workers.redis_client import redis_client

    try:
        redis_client().set(OUTBOX_CHECKED_KEY, "1", ex=OUTBOX_RECHECK_S)
    except Exception:
        logger.warning("Cannot set outbox checked mark in Redis")


@celery_app.task(name="outbox.flush")
def flush() -> int:
    """Повертає кількість опублікованих задач."""
    return asyncio.run(_flush())
