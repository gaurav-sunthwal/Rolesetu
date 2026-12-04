"""site_visits: one row per website visitor per day, for the admin panel

Revision ID: c4e6a8b0d2f1
Revises: a9c1e3f5b7d2
Create Date: 2026-12-04 20:00:00.000000

A new table only, so code from before this revision keeps working.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c4e6a8b0d2f1"
down_revision: str | Sequence[str] | None = "a9c1e3f5b7d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "site_visits",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("visitor", sa.String(length=64), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.UniqueConstraint("visitor", "day", name="uq_site_visits_visitor_day"),
    )
    op.create_index("ix_site_visits_created", "site_visits", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_site_visits_created", table_name="site_visits")
    op.drop_table("site_visits")
