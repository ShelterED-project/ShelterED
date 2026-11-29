"""Опитування API тривог за розкладом Celery beat (черга `default`)."""

import asyncio
import datetime as dt
import json
import logging

from redis import Redis

from app.core.config import get_settings
from app.core.db import standalone_session
from app.services import alerts as alerts_service
from app.services.alert_provider import AlertProvider, AlertsInUaProvider
from app.workers.celery_app import ALERTS_LESSON_START_INTERVAL_S, celery_app

logger = logging.getLogger(__name__)


async def _poll(provider: AlertProvider) -> dict[str, int | str]:
    """Спершу запит до API без БД: якщо тривоги, що стосуються наших шкіл, ті самі, що після
    останнього повного проходу, у БД нічого не змінилося б (опитування ідемпотентне) — не
    будимо Neon, лише позначаємо в Redis успіх джерела. Інакше (або раз на годину, або без
    Redis) — повний прохід під замком, як раніше."""
    from app.workers.redis_client import redis_client

    fp: str | None = None
    response = None
    try:
        response = await provider.active_alerts()
        r = redis_client()
        raw = r.get(alerts_service.POLL_LOCATIONS_KEY)
        if raw:
            fp = alerts_service.relevant_fingerprint(response, json.loads(raw))
            if r.get(alerts_service.POLL_FP_KEY) == fp.encode():
                _mark_success(r)
                return {"skipped": "unchanged"}
    except Exception:
        # Збій API чи Redis — повний прохід сам запише помилку джерела в БД.
        fp = None
    async with standalone_session() as session:
        result = await alerts_service.poll(session, provider)
        locations = None if "error" in result else await alerts_service.school_locations(session)
    if locations is not None:
        try:
            r = redis_client()
            ttl = alerts_service.POLL_FULL_PASS_S
            r.set(alerts_service.POLL_LOCATIONS_KEY, json.dumps(locations), ex=ttl)
            # Відбиток — з відповіді до проходу; якщо стан устиг змінитися, наступний запуск
            # просто зробить ще один (ідемпотентний) прохід.
            if response is not None:
                fp = alerts_service.relevant_fingerprint(response, locations)
                r.set(alerts_service.POLL_FP_KEY, fp, ex=ttl)
            _mark_success(r)
        except Exception:
            logger.warning("Cannot cache alert poll state in Redis")
    return result


def _mark_success(r: Redis) -> None:
    now = dt.datetime.now(dt.UTC)
    stale = get_settings().alerts_source_stale_s
    r.set(alerts_service.SOURCE_SUCCESS_KEY, now.isoformat(), ex=stale)


@celery_app.task(name="alerts.poll")
def poll() -> dict[str, int | str]:
    """Ідемпотентна: повторний чи паралельний запуск не дублює тривоги, перекличку й push.
    Без ALERTS_API_TOKEN нічого не робить (лишається ручна кнопка)."""
    settings = get_settings()
    if not settings.alerts_polling_enabled:
        return {"skipped": "disabled"}
    return asyncio.run(_poll(AlertsInUaProvider(settings)))


async def _auto_close() -> dict[str, int]:
    async with standalone_session() as session:
        return await alerts_service.auto_close_stale(session, get_settings())


@celery_app.task(name="alerts.auto_close")
def auto_close() -> dict[str, int]:
    """Забуті ручні тривоги й переклички (ALERTS_MANUAL_MAX_HOURS). Ідемпотентна."""
    return asyncio.run(_auto_close())


# Вікно «урок щойно почався» — два інтервали beat: запас на затримку beat чи черги, щоб
# старт уроку між двома запусками не загубився. Дублів немає: клас із перекличкою цієї
# тривоги пропускається.
LESSON_START_WINDOW = dt.timedelta(seconds=2 * ALERTS_LESSON_START_INTERVAL_S)


async def _lesson_starts() -> dict[str, int]:
    async with standalone_session() as session:
        return await alerts_service.react_lesson_starts(session, LESSON_START_WINDOW)


@celery_app.task(name="alerts.lesson_starts")
def lesson_starts() -> dict[str, int]:
    """Урок почався під час активної тривоги → перекличка + push `alert`, як на початку
    тривоги. Ідемпотентна: повтор чи паралельний запуск не дублює перекличку й push."""
    return asyncio.run(_lesson_starts())
