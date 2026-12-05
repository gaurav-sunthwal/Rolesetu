"""crawler_hits: fetches of public pages by known AI and search crawlers, per day

Revision ID: d6f8b0c2e4a7
Revises: c5e7a9b1d3f6
Create Date: 2026-12-05 16:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "d6f8b0c2e4a7"
down_revision: str | Sequence[str] | None = "c5e7a9b1d3f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS crawler_hits (
            id uuid PRIMARY KEY,
            day date NOT NULL,
            bot varchar(40) NOT NULL,
            path varchar(200) NOT NULL,
            hits integer NOT NULL DEFAULT 1,
            CONSTRAINT uq_crawler_hits_day_bot_path UNIQUE (day, bot, path)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS crawler_hits")
