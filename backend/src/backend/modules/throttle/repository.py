import uuid
from datetime import datetime

from sqlalchemy import String, cast, delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.throttle.models import WriteCounter
from backend.modules.users.models import User


async def increment(db: AsyncSession, scope: str, subject: str, window_start: datetime) -> int:
    """Adds one to the caller's count for this minute and returns the new count,
    in one statement, so two requests at once can't both read the old value.
    """
    statement = (
        insert(WriteCounter)
        .values(scope=scope, subject=subject, window_start=window_start, count=1)
        .on_conflict_do_update(
            index_elements=["scope", "subject", "window_start"],
            set_={"count": WriteCounter.count + 1},
        )
        .returning(WriteCounter.count)
    )
    return (await db.execute(statement)).scalar_one()


async def prune(db: AsyncSession, before: datetime) -> None:
    await db.execute(delete(WriteCounter).where(WriteCounter.window_start < before))


async def unusual_users(
    db: AsyncSession, since: datetime, busiest_at_least: int, limit: int
) -> list[tuple[uuid.UUID, str, int, int, datetime | None, datetime | None, str | None]]:
    """Users with a minute of at least `busiest_at_least` changes since `since`,
    plus everyone currently suspended, busiest first.
    """
    bursts = (
        select(
            WriteCounter.subject.label("subject"),
            func.max(WriteCounter.count).label("busiest_minute"),
            func.sum(WriteCounter.count).label("writes"),
            func.max(WriteCounter.window_start).label("last_active"),
        )
        .where(WriteCounter.scope == "user", WriteCounter.window_start >= since)
        .group_by(WriteCounter.subject)
        .subquery()
    )
    result = await db.execute(
        select(
            User.id,
            User.email,
            func.coalesce(bursts.c.busiest_minute, 0),
            func.coalesce(bursts.c.writes, 0),
            bursts.c.last_active,
            User.suspended_at,
            User.suspended_reason,
        )
        .outerjoin(bursts, bursts.c.subject == cast(User.id, String))
        .where(or_(bursts.c.busiest_minute >= busiest_at_least, User.suspended_at.is_not(None)))
        .order_by(func.coalesce(bursts.c.busiest_minute, 0).desc(), User.email)
        .limit(limit)
    )
    return [tuple(row) for row in result.tuples().all()]
