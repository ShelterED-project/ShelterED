"""Повідомлення між батьками та вчителями / адміністрацією школи.

Розмова привʼязана до конкретного дорослого з батьків, а не до дитини: мама й тато мають кожен
свою (приватність). `kind='teacher'` — з одним вчителем, `kind='admin'` — спільна скринька всіх
адміністраторів школи. Права (хто кому може писати) перевіряє сервіс у момент запиту за
`parent_child` і `class_membership`, тож у розмові немає полів про дітей.
"""

import datetime as dt
import uuid

from sqlalchemy import CheckConstraint, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, uuid_pk

MESSAGE_MAX_CHARS = 2000


class Conversation(TimestampMixin, Base):
    __tablename__ = "conversation"
    __table_args__ = (
        CheckConstraint("kind IN ('teacher', 'admin')", name="kind"),
        CheckConstraint(
            "(kind = 'teacher') = (teacher_id IS NOT NULL)", name="teacher_only_for_teacher"
        ),
        # Одна розмова на пару «батьки ↔ вчитель» і «батьки ↔ адміністрація школи»: на цих
        # індексах тримається INSERT ... ON CONFLICT DO NOTHING при першому повідомленні.
        Index(
            "uq_conversation_parent_teacher",
            "parent_id",
            "teacher_id",
            unique=True,
            postgresql_where=text("kind = 'teacher'"),
        ),
        Index(
            "uq_conversation_parent_school_admin",
            "parent_id",
            "school_id",
            unique=True,
            postgresql_where=text("kind = 'admin'"),
        ),
        Index("ix_conversation_teacher_id", "teacher_id"),
        Index("ix_conversation_school_id_kind", "school_id", "kind"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    school_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("school.id", ondelete="CASCADE"))
    parent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"))
    kind: Mapped[str]
    teacher_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("app_user.id", ondelete="CASCADE")
    )
    last_message_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class Message(Base):
    __tablename__ = "message"
    __table_args__ = (
        CheckConstraint(f"char_length(body) BETWEEN 1 AND {MESSAGE_MAX_CHARS}", name="body_length"),
        Index("ix_message_conversation_id_created_at", "conversation_id", "created_at"),
    )

    # Id створює клієнт (принцип 2): повтор відправки з тим самим id не дає дубля.
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversation.id", ondelete="CASCADE")
    )
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"))
    body: Mapped[str]
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class ConversationRead(Base):
    """До якого моменту користувач прочитав розмову. Окремо на кожного: спільну скриньку
    адміністрації читають кілька людей."""

    __tablename__ = "conversation_read"

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversation.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("app_user.id", ondelete="CASCADE"), primary_key=True
    )
    last_read_at: Mapped[dt.datetime]
