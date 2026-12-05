"""users: where each new account came from (UTM tags, referring site, own answer)

Revision ID: b3d5f7a9c1e4
Revises: c4e6a8b0d2f1
Create Date: 2026-12-05 12:00:00.000000

Nullable columns only, written idempotently, so code from before this revision
keeps working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b3d5f7a9c1e4"
down_revision: str | Sequence[str] | None = "c4e6a8b0d2f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = {
    "signup_utm_source": "varchar(100)",
    "signup_utm_medium": "varchar(100)",
    "signup_utm_campaign": "varchar(100)",
    "signup_referrer": "varchar(255)",
    "heard_about": "varchar(40)",
    "heard_about_detail": "varchar(120)",
}


def upgrade() -> None:
    for name, kind in COLUMNS.items():
        op.execute(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {name} {kind}")


def downgrade() -> None:
    for name in COLUMNS:
        op.execute(f"ALTER TABLE users DROP COLUMN IF EXISTS {name}")
