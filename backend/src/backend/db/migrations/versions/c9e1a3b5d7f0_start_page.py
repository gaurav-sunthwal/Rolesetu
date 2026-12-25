"""start_page_events and extension_link_emails, for the ad landing page (/start)

Revision ID: c9e1a3b5d7f0
Revises: b8d0f2a4c6e8
Create Date: 2026-12-25 10:00:00.000000

New tables only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "c9e1a3b5d7f0"
down_revision: str | Sequence[str] | None = "b8d0f2a4c6e8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UPGRADE = (
    """
CREATE TABLE IF NOT EXISTS start_page_events (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    visitor varchar(64) NOT NULL,
    action varchar(20) NOT NULL,
    detail varchar(100),
    source varchar(100),
    device varchar(10) NOT NULL
)
""",
    "CREATE INDEX IF NOT EXISTS ix_start_page_events_created ON start_page_events (created_at)",
    """
CREATE TABLE IF NOT EXISTS extension_link_emails (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    email varchar(320) NOT NULL,
    source varchar(100),
    device varchar(10) NOT NULL,
    status varchar(10) NOT NULL,
    opened_at timestamptz,
    clicked_at timestamptz
)
""",
    "CREATE INDEX IF NOT EXISTS ix_extension_link_emails_created "
    "ON extension_link_emails (created_at, id)",
    "CREATE INDEX IF NOT EXISTS ix_extension_link_emails_email ON extension_link_emails (email)",
)


def upgrade() -> None:
    for statement in UPGRADE:
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS extension_link_emails")
    op.execute("DROP TABLE IF EXISTS start_page_events")
