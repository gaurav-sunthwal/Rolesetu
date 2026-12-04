from datetime import datetime

from sqlalchemy import DateTime, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base


class WriteCounter(Base):
    """How many changes one caller sent in one minute. A caller is a signed-in
    user (scope "user", subject = user id) or an address (scope "ip", subject =
    its hash; the address itself is never kept). Rows older than a week are
    pruned, so the table stays small.
    """

    __tablename__ = "write_counters"
    __table_args__ = (Index("ix_write_counters_window", "window_start"),)

    scope: Mapped[str] = mapped_column(String(8), primary_key=True)
    subject: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    count: Mapped[int] = mapped_column(default=0)
