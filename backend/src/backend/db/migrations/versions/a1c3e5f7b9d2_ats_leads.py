"""ats_leads: signed-out visitors who asked for their ATS report by email

Revision ID: a1c3e5f7b9d2
Revises: f9b1d3e5a7c8
Create Date: 2026-12-09 18:00:00.000000

A new table, written idempotently, so code from before this revision keeps working.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a1c3e5f7b9d2"
down_revision: str | Sequence[str] | None = "f9b1d3e5a7c8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STATEMENTS = (
    """
    CREATE TABLE IF NOT EXISTS ats_leads (
        id uuid PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        email varchar NOT NULL,
        name varchar,
        score integer NOT NULL,
        wants_tips boolean NOT NULL DEFAULT false,
        client_hash varchar NOT NULL
    )
    """,
    "CREATE UNIQUE INDEX IF NOT EXISTS ix_ats_leads_email ON ats_leads (email)",
    "CREATE INDEX IF NOT EXISTS ix_ats_leads_client_created ON ats_leads (client_hash, created_at)",
)


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS ats_leads")
