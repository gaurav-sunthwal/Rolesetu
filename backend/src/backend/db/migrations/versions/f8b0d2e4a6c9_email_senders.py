"""email_senders: the Gmail account Rolesetu's email is sent from, set in admin

Revision ID: f8b0d2e4a6c9
Revises: e7a9c1d3f5b8
Create Date: 2026-12-06 12:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "f8b0d2e4a6c9"
down_revision: str | Sequence[str] | None = "e7a9c1d3f5b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS email_senders (
    id uuid PRIMARY KEY,
    address varchar(320) NOT NULL,
    refresh_token text NOT NULL,
    connected_by varchar(320) NOT NULL,
    last_error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
)
"""


def upgrade() -> None:
    op.execute(CREATE)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS email_senders")
