"""The Gmail account Rolesetu sends its email from, as connected in the admin panel."""

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class EmailSender(IdMixin, TimestampMixin, Base):
    """At most one row. Belongs to Rolesetu, not a user: admin routes only."""

    __tablename__ = "email_senders"

    address: Mapped[str] = mapped_column(String(320))
    # Encrypted with core/encryption. Never returned by the API.
    refresh_token: Mapped[str] = mapped_column(Text)
    connected_by: Mapped[str] = mapped_column(String(320))
    # Google's reason the last send was refused; None while it works.
    last_error: Mapped[str | None] = mapped_column(Text, default=None)
