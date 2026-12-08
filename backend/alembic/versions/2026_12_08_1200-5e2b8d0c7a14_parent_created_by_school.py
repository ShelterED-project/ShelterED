"""parent created by school

`app_user.created_by_school_id`: школа, адміністрація якої створила акаунт батьків. Прав не
дає, лише показує адміну створених батьків до прив'язки дитини. Наявних батьків не заповнюємо:
їх видно через прив'язаних дітей.

Revision ID: 5e2b8d0c7a14
Revises: 1fb607c5cad3
Create Date: 2026-12-08 12:00:00.000000+00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "5e2b8d0c7a14"
down_revision: str | Sequence[str] | None = "1fb607c5cad3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("app_user", sa.Column("created_by_school_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_app_user_created_by_school_id_school"),
        "app_user",
        "school",
        ["created_by_school_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_app_user_created_by_school_id",
        "app_user",
        ["created_by_school_id"],
        unique=False,
        postgresql_where=sa.text("created_by_school_id IS NOT NULL"),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(
        "ix_app_user_created_by_school_id",
        table_name="app_user",
        postgresql_where=sa.text("created_by_school_id IS NOT NULL"),
    )
    op.drop_constraint(
        op.f("fk_app_user_created_by_school_id_school"), "app_user", type_="foreignkey"
    )
    op.drop_column("app_user", "created_by_school_id")
