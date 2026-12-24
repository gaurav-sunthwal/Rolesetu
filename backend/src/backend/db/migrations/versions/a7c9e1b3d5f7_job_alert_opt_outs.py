"""job_alert_opt_outs: who unsubscribed from the daily job alert, and why

Revision ID: a7c9e1b3d5f7
Revises: f4b6d8e0a2c3
Create Date: 2026-12-24 10:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a7c9e1b3d5f7"
down_revision: str | Sequence[str] | None = "f4b6d8e0a2c3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS job_alert_opt_outs (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    reason varchar(30),
    note varchar(200),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
)
"""


def upgrade() -> None:
    op.execute(CREATE)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS job_alert_opt_outs")
