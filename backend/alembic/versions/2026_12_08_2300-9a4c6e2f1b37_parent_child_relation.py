"""parent child relation

`parent_child.relation`: ким дорослий доводиться дитині (mother, father, grandparent, sibling,
guardian, other). Вказують батьки під час прив'язки; наявні прив'язки лишаються з NULL.

Revision ID: 9a4c6e2f1b37
Revises: 5e2b8d0c7a14
Create Date: 2026-12-08 23:00:00.000000+00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "9a4c6e2f1b37"
down_revision: str | Sequence[str] | None = "5e2b8d0c7a14"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("parent_child", sa.Column("relation", sa.String(), nullable=True))
    op.create_check_constraint(
        op.f("ck_parent_child_relation"),
        "parent_child",
        "relation IS NULL OR relation IN "
        "('mother', 'father', 'grandparent', 'sibling', 'guardian', 'other')",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f("ck_parent_child_relation"), "parent_child", type_="check")
    op.drop_column("parent_child", "relation")
