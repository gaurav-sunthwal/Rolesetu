"""job_alert_events: opens and link clicks of the daily job alert email

Revision ID: b8d0f2a4c6e8
Revises: a7c9e1b3d5f7
Create Date: 2026-12-24 18:00:00.000000

A new table only, written idempotently, so code from before this revision keeps
working and the DDL can be applied ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b8d0f2a4c6e8"
down_revision: str | Sequence[str] | None = "a7c9e1b3d5f7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CREATE = """
CREATE TABLE IF NOT EXISTS job_alert_events (
    id uuid PRIMARY KEY,
    email_id uuid NOT NULL REFERENCES outreach_emails(id) ON DELETE CASCADE,
    kind varchar(10) NOT NULL,
    job_key varchar(100) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT job_alert_events_email_id_kind_job_key_key UNIQUE (email_id, kind, job_key)
)
"""


def upgrade() -> None:
    op.execute(CREATE)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS job_alert_events")
