"""ats_uploads: every resume sent to the ATS checker, its R2 key and outcome

Revision ID: 1a11d6ae6573
Revises: b2d4f6a8c0e1
Create Date: 2026-12-10 12:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "1a11d6ae6573"
down_revision: str | Sequence[str] | None = "b2d4f6a8c0e1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS ats_uploads (
    id uuid PRIMARY KEY,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    client_hash varchar NOT NULL,
    kind varchar NOT NULL,
    storage_key varchar NOT NULL,
    size_bytes integer NOT NULL,
    outcome varchar NOT NULL,
    score integer,
    email varchar,
    name varchar,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
)
"""
INDEXES = (
    "CREATE INDEX IF NOT EXISTS ix_ats_uploads_created ON ats_uploads (created_at)",
    "CREATE INDEX IF NOT EXISTS ix_ats_uploads_user_id ON ats_uploads (user_id)",
)


def upgrade() -> None:
    op.execute(CREATE)
    for index in INDEXES:
        op.execute(index)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS ats_uploads")
