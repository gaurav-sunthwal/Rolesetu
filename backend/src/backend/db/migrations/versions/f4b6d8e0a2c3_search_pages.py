"""search_pages: whether Google has each page of the site in its index

Revision ID: f4b6d8e0a2c3
Revises: 1a11d6ae6573
Create Date: 2026-12-18 10:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "f4b6d8e0a2c3"
down_revision: str | Sequence[str] | None = "1a11d6ae6573"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS search_pages (
    url varchar(500) PRIMARY KEY,
    kind varchar(20) NOT NULL,
    listed boolean NOT NULL,
    indexed boolean,
    state varchar(100),
    last_crawled timestamptz,
    checked_at timestamptz,
    indexed_on date
)
"""


def upgrade() -> None:
    op.execute(CREATE)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS search_pages")
