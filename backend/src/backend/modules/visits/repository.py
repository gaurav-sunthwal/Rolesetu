from datetime import date, datetime

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.visits.models import SiteVisit


async def add(
    db: AsyncSession,
    *,
    visitor: str,
    day: date,
    channel: str | None = None,
    source: str | None = None,
    landing: str | None = None,
) -> None:
    """Records the visit, unless this visitor was already counted that day."""
    await db.execute(
        insert(SiteVisit)
        .values(visitor=visitor, day=day, channel=channel, source=source, landing=landing)
        .on_conflict_do_nothing(index_elements=[SiteVisit.visitor, SiteVisit.day])
    )


async def prune(db: AsyncSession, before: datetime) -> None:
    await db.execute(delete(SiteVisit).where(SiteVisit.created_at < before))
