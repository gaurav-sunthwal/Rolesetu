"""feature_events and users.signup_via: what the new features are used for, and
which feature brought a sign-up

Revision ID: f9b1d3e5a7c8
Revises: e8a0c2d4f6b8
Create Date: 2026-12-09 15:00:00.000000

A new table and a nullable column, written idempotently, so code from before this
revision keeps working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "f9b1d3e5a7c8"
down_revision: str | Sequence[str] | None = "e8a0c2d4f6b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STATEMENTS = (
    """
    CREATE TABLE IF NOT EXISTS feature_events (
        id uuid PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        feature varchar(20) NOT NULL,
        action varchar(20) NOT NULL,
        detail varchar(30),
        score integer,
        client_hash varchar(64),
        user_id uuid REFERENCES users (id) ON DELETE CASCADE
    )
    """,
    "CREATE INDEX IF NOT EXISTS ix_feature_events_feature_created"
    " ON feature_events (feature, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_feature_events_user ON feature_events (user_id)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_via varchar(30)",
)


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS signup_via")
    op.execute("DROP TABLE IF EXISTS feature_events")
