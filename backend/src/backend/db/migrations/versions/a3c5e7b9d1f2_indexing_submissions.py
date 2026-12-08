"""indexing_submissions: what Google's Indexing API was last told about each page

Revision ID: a3c5e7b9d1f2
Revises: f8b0d2e4a6c9
Create Date: 2026-12-08 12:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a3c5e7b9d1f2"
down_revision: str | Sequence[str] | None = "f8b0d2e4a6c9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS indexing_submissions (
    url varchar(500) PRIMARY KEY,
    action varchar(20) NOT NULL,
    content_hash varchar(64),
    sent_at timestamptz NOT NULL,
    error varchar(200)
)
"""
INDEX = (
    "CREATE INDEX IF NOT EXISTS ix_indexing_submissions_sent_at ON indexing_submissions (sent_at)"
)


def upgrade() -> None:
    op.execute(CREATE)
    op.execute(INDEX)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS indexing_submissions")
