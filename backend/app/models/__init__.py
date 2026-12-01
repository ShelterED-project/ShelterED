# Імпорт усіх модулів моделей реєструє таблиці в Base.metadata (потрібно Alembic).
from app.models import (
    alerts,
    auth,
    lessons,
    messages,
    outbox,
    packs,
    privacy,
    push,
    rollcall,
    school,
    stats,
    sync,
    test_analysis,
    tutor,
    wellbeing,
)
from app.models.base import Base

__all__ = [
    "Base",
    "alerts",
    "auth",
    "lessons",
    "messages",
    "outbox",
    "packs",
    "privacy",
    "push",
    "rollcall",
    "school",
    "stats",
    "sync",
    "test_analysis",
    "tutor",
    "wellbeing",
]
