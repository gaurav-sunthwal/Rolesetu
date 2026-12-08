"""indexnow_submissions: what IndexNow (Bing and others) was last told about each page

Revision ID: e8a0c2d4f6b8
Revises: c5e7a9b1d3f4
Create Date: 2026-12-09 12:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e8a0c2d4f6b8"
down_revision: str | Sequence[str] | None = "c5e7a9b1d3f4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS indexnow_submissions (
    url varchar(500) PRIMARY KEY,
    action varchar(20) NOT NULL,
    content_hash varchar(64),
    sent_at timestamptz NOT NULL
)
"""


def upgrade() -> None:
    op.execute(CREATE)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS indexnow_submissions")
