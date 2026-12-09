"""ats_leads.source: whether a contact came from a checked resume or was typed in

Revision ID: b2d4f6a8c0e1
Revises: a1c3e5f7b9d2
Create Date: 2026-12-09 20:00:00.000000

A column with a default, added idempotently: code from before keeps working.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b2d4f6a8c0e1"
down_revision: str | Sequence[str] | None = "a1c3e5f7b9d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE ats_leads ADD COLUMN IF NOT EXISTS source varchar(20)"
        " NOT NULL DEFAULT 'report_email'"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE ats_leads DROP COLUMN IF EXISTS source")
