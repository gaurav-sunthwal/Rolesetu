"""site_visits: campaign tags, device and country, for the admin Traffic page

Revision ID: e7a9c1d3f5b8
Revises: d6f8b0c2e4a7
Create Date: 2026-12-05 18:00:00.000000

Nullable columns and indexes only, written idempotently, so code from before this
revision keeps working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e7a9c1d3f5b8"
down_revision: str | Sequence[str] | None = "d6f8b0c2e4a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = {
    "utm_medium": "varchar(100)",
    "utm_campaign": "varchar(100)",
    "utm_content": "varchar(100)",
    "device": "varchar(10)",
    "country": "varchar(2)",
}
INDEXES = {"ix_site_visits_day": "day", "ix_site_visits_source_day": "source, day"}


def upgrade() -> None:
    for name, kind in COLUMNS.items():
        op.execute(f"ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS {name} {kind}")
    for name, columns in INDEXES.items():
        op.execute(f"CREATE INDEX IF NOT EXISTS {name} ON site_visits ({columns})")


def downgrade() -> None:
    for name in INDEXES:
        op.execute(f"DROP INDEX IF EXISTS {name}")
    for name in COLUMNS:
        op.execute(f"ALTER TABLE site_visits DROP COLUMN IF EXISTS {name}")
