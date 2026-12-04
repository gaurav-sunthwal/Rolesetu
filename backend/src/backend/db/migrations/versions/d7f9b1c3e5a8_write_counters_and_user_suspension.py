"""write_counters and users.suspended_at: a rate limit under every change, and account suspension

Revision ID: d7f9b1c3e5a8
Revises: c4e6a8b0d2f3
Create Date: 2026-11-22 13:30:00.000000

Only adds a table and nullable columns, so code from before this revision keeps working.
Written with IF NOT EXISTS so it can be added by hand ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "d7f9b1c3e5a8"
down_revision: str | Sequence[str] | None = "c4e6a8b0d2f3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UPGRADE = [
    """CREATE TABLE IF NOT EXISTS write_counters (
        scope VARCHAR(8) NOT NULL,
        subject VARCHAR(64) NOT NULL,
        window_start TIMESTAMP WITH TIME ZONE NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (scope, subject, window_start)
    )""",
    "CREATE INDEX IF NOT EXISTS ix_write_counters_window ON write_counters (window_start)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP WITH TIME ZONE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_reason TEXT",
]


def upgrade() -> None:
    for statement in UPGRADE:
        op.execute(statement)


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS suspended_reason")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS suspended_at")
    op.execute("DROP TABLE IF EXISTS write_counters")
