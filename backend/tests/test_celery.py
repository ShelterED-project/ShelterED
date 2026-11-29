import threading
from contextlib import asynccontextmanager

import pytest
from sqlalchemy import select

from app.models.outbox import TaskOutbox
from app.workers import celery_app as celery_module
from app.workers import outbox as outbox_worker
from app.workers.celery_app import celery_app
from app.workers.system import ping


def test_queues():
    names = {queue.name for queue in celery_app.conf.task_queues}
    assert names == {"default", "push", "sync", "media"}
    assert celery_app.conf.task_default_queue == "default"


def test_reliability_settings():
    assert celery_app.conf.task_acks_late is True
    assert celery_app.conf.worker_prefetch_multiplier == 1


def test_ping_runs_locally():
    # Виклик як звичайної функції — без брокера; з брокером перевіряється вручну.
    assert ping() == "pong"


@pytest.mark.anyio
async def test_enqueue_publishes_off_the_event_loop_with_short_retries(monkeypatch):
    """`send_task` блокує (Redis, повтори публікації): з async-обробника він іде в потоці, а
    повтори короткі, тож недоступний брокер не тримає запит API; помилка не пробивається."""
    loop_thread = threading.get_ident()
    calls = []

    def send_task(name, args=None, queue=None, **options):
        calls.append((threading.get_ident(), name, options))
        if name == "broken":
            raise ConnectionError("broker down")

    async def store(name, args, queue):
        stored.append((name, args, queue))

    stored = []
    monkeypatch.setattr(celery_app, "send_task", send_task)
    monkeypatch.setattr(celery_module, "_store_in_outbox", store)
    await celery_module.enqueue("stats.recompute_student", args=["x"])
    await celery_module.enqueue("broken")
    assert [c[1] for c in calls] == ["stats.recompute_student", "broken"]
    assert stored == [("broken", [], "default")]
    thread, _, options = calls[0]
    assert thread != loop_thread
    assert options["retry"] is True and options["retry_policy"]["max_retries"] <= 2


def test_tasks_without_catch_up_retry_transient_errors():
    """push.send (push тривоги) і sync.regrade_test не мають періодичного добирання: виняток
    (БД чи брокер недоступні) має дати повтор, а не загубити задачу."""
    for name in ("push.send", "sync.regrade_test"):
        task = celery_app.tasks[name]
        assert Exception in task.autoretry_for, name
        assert task.max_retries and task.max_retries > 0, name


def test_tasks_have_time_limits():
    """Завислий виклик не тримає воркер вічно; довгі періодичні задачі мають більший ліміт."""
    celery_app.loader.import_default_modules()
    conf = celery_app.conf
    assert 0 < conf.task_soft_time_limit < conf.task_time_limit
    for name in ("packs.refresh_all", "stats.refresh_all", "retention.purge"):
        task = celery_app.tasks[name]
        assert conf.task_soft_time_limit < task.soft_time_limit < task.time_limit, name
    # Прибирання журналу подій зупиняється само раніше за м'який ліміт.
    from app.services.retention import SYNC_EVENT_MAX_S

    assert SYNC_EVENT_MAX_S < celery_app.tasks["retention.purge"].soft_time_limit


@pytest.mark.anyio
async def test_task_is_kept_in_outbox_while_broker_is_down(db_session, monkeypatch, enqueued):
    """Брокер лежить у момент постановки: задача (push тривоги) записується в `task_outbox`,
    лишається там, доки брокер недоступний, і публікується `outbox.flush`, коли він повернувся."""

    @asynccontextmanager
    async def session():
        yield db_session

    monkeypatch.setattr(celery_module, "standalone_session", session)
    monkeypatch.setattr(outbox_worker, "standalone_session", session)
    working_send = celery_app.send_task

    def broker_down(*args, **kwargs):
        raise ConnectionError("broker down")

    monkeypatch.setattr(celery_app, "send_task", broker_down)
    payload = {"type": "alert", "class_id": "c1"}
    await celery_module.enqueue("push.send", args=[payload, "k1"], queue="push")
    row = await db_session.scalar(select(TaskOutbox))
    assert (row.task_name, row.args, row.queue, row.sent_at) == (
        "push.send",
        [payload, "k1"],
        "push",
        None,
    )

    assert await outbox_worker._flush() == 0
    await db_session.refresh(row)
    assert row.sent_at is None and row.attempts == 1

    monkeypatch.setattr(celery_app, "send_task", working_send)
    assert await outbox_worker._flush() == 1
    await db_session.refresh(row)
    assert row.sent_at is not None
    assert [(c.name, c.args, c.queue) for c in enqueued] == [("push.send", [payload, "k1"], "push")]
    # Повторний прохід нічого не публікує вдруге.
    assert await outbox_worker._flush() == 0
    assert len(enqueued) == 1


def test_outbox_is_flushed_by_beat():
    entry = celery_app.conf.beat_schedule["outbox-flush"]
    assert entry["task"] == "outbox.flush" and entry["schedule"] <= 60


def test_send_ignores_results(monkeypatch):
    from app.workers import celery_app as module

    sent = {}
    monkeypatch.setattr(module.celery_app, "send_task", lambda name, **kw: sent.update(kw))
    module._send("x.y", [], "default", {})
    assert sent["ignore_result"] is True
    assert celery_app.conf.task_ignore_result is True


def test_outbox_flush_skips_db_without_pending_mark(monkeypatch):
    """Без позначки в Redis flush не ходить у БД — Neon може засинати."""
    import asyncio

    from app.workers import outbox

    monkeypatch.setattr(outbox, "_pending", lambda: False)

    def boom():
        raise AssertionError("DB must not be touched")

    monkeypatch.setattr(outbox, "standalone_session", boom)
    assert asyncio.run(outbox._flush()) == 0


def test_outbox_pending_rechecks_db_when_checked_mark_missing(monkeypatch):
    """Позначка втрачена (Redis лежав чи перестворений) — flush однаково періодично перевіряє БД."""
    from app.workers import outbox, redis_client

    keys: set[str] = set()

    class FakeRedis:
        def exists(self, key):
            return key in keys

        def delete(self, key):
            keys.discard(key)

        def set(self, key, value, ex=None):
            keys.add(key)

    monkeypatch.setattr(redis_client, "redis_client", lambda: FakeRedis())
    assert outbox._pending() is True  # ще не перевіряли
    outbox._clear_pending()
    assert outbox._pending() is True  # позначку прибрали, але БД ще не перевірена
    outbox._mark_checked()
    assert outbox._pending() is False  # перевірили нещодавно, позначки немає
    keys.add(outbox.celery_module.OUTBOX_PENDING_KEY)
    assert outbox._pending() is True
