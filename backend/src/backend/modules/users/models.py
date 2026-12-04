from datetime import datetime

from sqlalchemy import DateTime, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # The Firebase UID is the external identity; everything else keys off our own id.
    firebase_uid: Mapped[str] = mapped_column(unique=True, index=True)
    email: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str | None] = mapped_column(default=None)
    # Set by an admin after scripted or abusive use. A suspended account can't
    # use the API until an admin lifts it; nothing is deleted.
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    suspended_reason: Mapped[str | None] = mapped_column(Text, default=None)
