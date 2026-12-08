"""career_job_rankings: each user's scored Fresh jobs, so the page shows them at once

Revision ID: b4d6f8a0c2e3
Revises: a3c5e7b9d1f2
Create Date: 2026-12-08 13:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b4d6f8a0c2e3"
down_revision: str | Sequence[str] | None = "a3c5e7b9d1f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS career_job_rankings (
    user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    profile_version integer NOT NULL,
    collection_version integer NOT NULL,
    ranked jsonb NOT NULL,
    top jsonb NOT NULL,
    opened_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
)
"""
INDEX = (
    "CREATE INDEX IF NOT EXISTS ix_career_job_rankings_opened_at ON career_job_rankings (opened_at)"
)


def upgrade() -> None:
    op.execute(CREATE)
    op.execute(INDEX)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS career_job_rankings")
