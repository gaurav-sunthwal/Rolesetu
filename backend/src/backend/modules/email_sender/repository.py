from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.email_sender.models import EmailSender


async def get(db: AsyncSession) -> EmailSender | None:
    return (await db.execute(select(EmailSender).limit(1))).scalar_one_or_none()


async def replace(
    db: AsyncSession, *, address: str, encrypted_token: str, connected_by: str
) -> EmailSender:
    await db.execute(delete(EmailSender))
    sender = EmailSender(address=address, refresh_token=encrypted_token, connected_by=connected_by)
    db.add(sender)
    await db.flush()
    return sender


async def remove(db: AsyncSession) -> None:
    await db.execute(delete(EmailSender))


async def set_error(db: AsyncSession, error: str | None) -> None:
    await db.execute(update(EmailSender).values(last_error=error))
