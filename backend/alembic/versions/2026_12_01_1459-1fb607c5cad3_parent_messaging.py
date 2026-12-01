"""parent messaging

`conversation`: розмова одного з батьків із вчителем (`kind='teacher'`) або зі спільною
скринькою адміністрації школи (`kind='admin'`); по одній на пару (частинні унікальні індекси).
`message`: повідомлення з клієнтським id (ідемпотентна відправка). `conversation_read`: до
якого моменту кожен користувач прочитав розмову (лічильник непрочитаного).

Revision ID: 1fb607c5cad3
Revises: 8b72a9500e68
Create Date: 2026-12-01 14:59:49.862240+00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "1fb607c5cad3"
down_revision: str | Sequence[str] | None = "8b72a9500e68"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "conversation",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("school_id", sa.UUID(), nullable=False),
        sa.Column("parent_id", sa.UUID(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("teacher_id", sa.UUID(), nullable=True),
        sa.Column(
            "last_message_at",
            postgresql.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            postgresql.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            postgresql.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "(kind = 'teacher') = (teacher_id IS NOT NULL)",
            name=op.f("ck_conversation_teacher_only_for_teacher"),
        ),
        sa.CheckConstraint("kind IN ('teacher', 'admin')", name=op.f("ck_conversation_kind")),
        sa.ForeignKeyConstraint(
            ["parent_id"],
            ["app_user.id"],
            name=op.f("fk_conversation_parent_id_app_user"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["school_id"],
            ["school.id"],
            name=op.f("fk_conversation_school_id_school"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["teacher_id"],
            ["app_user.id"],
            name=op.f("fk_conversation_teacher_id_app_user"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_conversation")),
    )
    op.create_index(
        "ix_conversation_school_id_kind", "conversation", ["school_id", "kind"], unique=False
    )
    op.create_index("ix_conversation_teacher_id", "conversation", ["teacher_id"], unique=False)
    op.create_index(
        "uq_conversation_parent_school_admin",
        "conversation",
        ["parent_id", "school_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'admin'"),
    )
    op.create_index(
        "uq_conversation_parent_teacher",
        "conversation",
        ["parent_id", "teacher_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'teacher'"),
    )
    op.create_table(
        "conversation_read",
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("last_read_at", postgresql.TIMESTAMP(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversation.id"],
            name=op.f("fk_conversation_read_conversation_id_conversation"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["app_user.id"],
            name=op.f("fk_conversation_read_user_id_app_user"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("conversation_id", "user_id", name=op.f("pk_conversation_read")),
    )
    op.create_table(
        "message",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("author_id", sa.UUID(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            postgresql.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "char_length(body) BETWEEN 1 AND 2000", name=op.f("ck_message_body_length")
        ),
        sa.ForeignKeyConstraint(
            ["author_id"],
            ["app_user.id"],
            name=op.f("fk_message_author_id_app_user"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversation.id"],
            name=op.f("fk_message_conversation_id_conversation"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_message")),
    )
    op.create_index(
        "ix_message_conversation_id_created_at",
        "message",
        ["conversation_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_message_conversation_id_created_at", table_name="message")
    op.drop_table("message")
    op.drop_table("conversation_read")
    op.drop_index(
        "uq_conversation_parent_teacher",
        table_name="conversation",
        postgresql_where=sa.text("kind = 'teacher'"),
    )
    op.drop_index(
        "uq_conversation_parent_school_admin",
        table_name="conversation",
        postgresql_where=sa.text("kind = 'admin'"),
    )
    op.drop_index("ix_conversation_teacher_id", table_name="conversation")
    op.drop_index("ix_conversation_school_id_kind", table_name="conversation")
    op.drop_table("conversation")
