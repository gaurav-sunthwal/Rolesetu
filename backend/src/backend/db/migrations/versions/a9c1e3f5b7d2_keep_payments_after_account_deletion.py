"""keep payment records after an account is deleted, with the user link removed

Revision ID: a9c1e3f5b7d2
Revises: d7f9b1c3e5a8, f1b3d5e7a9c2
Create Date: 2026-12-04 16:00:00.000000

Orders, autopay mandates and the admin's billing actions are money records that
must outlive the account (tax), so deleting a user now empties their user_id
instead of deleting the rows. Everything else about the person still goes.

Also joins the two heads that were open, so `alembic upgrade head` works again.
Only relaxes constraints, so code from before this revision keeps working.
Written to be safe to run twice, or by hand ahead of the deploy.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a9c1e3f5b7d2"
down_revision: str | Sequence[str] | None = ("d7f9b1c3e5a8", "f1b3d5e7a9c2")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

KEPT = ["billing_orders", "billing_subscriptions", "billing_admin_actions"]


def _point_at_users(table: str, on_delete: str) -> list[str]:
    return [
        f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {table}_user_id_fkey",
        f"ALTER TABLE {table} ADD CONSTRAINT {table}_user_id_fkey"
        f" FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE {on_delete}",
    ]


def upgrade() -> None:
    for table in KEPT:
        op.execute(f"ALTER TABLE {table} ALTER COLUMN user_id DROP NOT NULL")
        for statement in _point_at_users(table, "SET NULL"):
            op.execute(statement)


def downgrade() -> None:
    # user_id stays nullable: rows of deleted accounts may already have none.
    for table in KEPT:
        for statement in _point_at_users(table, "CASCADE"):
            op.execute(statement)
