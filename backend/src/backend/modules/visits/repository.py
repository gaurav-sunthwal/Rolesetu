from datetime import date, datetime

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.visits.models import CrawlerHit, SiteVisit


async def add(
    db: AsyncSession,
    *,
    visitor: str,
    day: date,
    channel: str | None = None,
    source: str | None = None,
    landing: str | None = None,
    tags: dict[str, str | None] | None = None,
    device: str | None = None,
    country: str | None = None,
) -> None:
    """Records the visit once per visitor per day. A later visit that says where it
    came from fills in a visit already counted as direct; it never adds a second row."""
    tags = tags or {}
    where_from = {"channel": channel, "source": source, "landing": landing, **tags}
    new_visit = insert(SiteVisit).values(
        visitor=visitor, day=day, device=device, country=country, **where_from
    )
    keys = [SiteVisit.visitor, SiteVisit.day]
    if channel is None:
        await db.execute(new_visit.on_conflict_do_nothing(index_elements=keys))
        return
    await db.execute(
        new_visit.on_conflict_do_update(
            index_elements=keys,
            set_=where_from,
            where=SiteVisit.channel.is_(None),
        )
    )


async def prune(db: AsyncSession, before: datetime) -> None:
    await db.execute(delete(SiteVisit).where(SiteVisit.created_at < before))


async def add_crawler_hit(db: AsyncSession, *, day: date, bot: str, path: str) -> None:
    """One more fetch of `path` by `bot` on `day`, counted in a single upsert."""
    insert_hit = insert(CrawlerHit).values(day=day, bot=bot, path=path, hits=1)
    await db.execute(
        insert_hit.on_conflict_do_update(
            constraint="uq_crawler_hits_day_bot_path",
            set_={"hits": CrawlerHit.hits + 1},
        )
    )


async def prune_crawler_hits(db: AsyncSession, before: date) -> None:
    await db.execute(delete(CrawlerHit).where(CrawlerHit.day < before))
