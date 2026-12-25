import uuid
from datetime import date, datetime

from sqlalchemy import Date, Row, SQLColumnExpression, cast, delete, func, select, tuple_, update
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.start_page.models import ExtensionLinkEmail, StartPageEvent
from backend.modules.start_page.schemas import EmailOutcome

_visitors = func.count(StartPageEvent.visitor.distinct())


async def recently_requested(db: AsyncSession, email: str, since: datetime) -> bool:
    return bool(
        await db.scalar(
            select(ExtensionLinkEmail.id)
            .where(
                ExtensionLinkEmail.email == email,
                ExtensionLinkEmail.created_at >= since,
                ExtensionLinkEmail.status != "failed",
            )
            .limit(1)
        )
    )


async def set_status(db: AsyncSession, email_id: uuid.UUID, status: str) -> None:
    await db.execute(
        update(ExtensionLinkEmail).where(ExtensionLinkEmail.id == email_id).values(status=status)
    )


async def mark_seen(db: AsyncSession, email_id: uuid.UUID, *, clicked: bool) -> None:
    """Keeps the first open and the first click. A click means it was opened."""
    values = {"opened_at": func.coalesce(ExtensionLinkEmail.opened_at, func.now())}
    if clicked:
        values["clicked_at"] = func.coalesce(ExtensionLinkEmail.clicked_at, func.now())
    await db.execute(
        update(ExtensionLinkEmail).where(ExtensionLinkEmail.id == email_id).values(**values)
    )


async def prune_events(db: AsyncSession, before: datetime) -> None:
    await db.execute(delete(StartPageEvent).where(StartPageEvent.created_at < before))


async def actions(db: AsyncSession, since: datetime) -> list[Row[str, str | None, int, int]]:
    times = func.count()
    result = await db.execute(
        select(StartPageEvent.action, StartPageEvent.detail, times, _visitors)
        .where(StartPageEvent.created_at >= since)
        .group_by(StartPageEvent.action, StartPageEvent.detail)
        .order_by(times.desc())
        .limit(200)
    )
    return list(result.all())


async def visitors(db: AsyncSession, since: datetime) -> int:
    return (
        await db.scalar(
            select(_visitors).where(
                StartPageEvent.created_at >= since, StartPageEvent.action == "view"
            )
        )
        or 0
    )


async def visitors_by[T](
    db: AsyncSession, since: datetime, column: SQLColumnExpression[T]
) -> dict[T, int]:
    result = await db.execute(
        select(column, _visitors)
        .where(StartPageEvent.created_at >= since, StartPageEvent.action == "view")
        .group_by(column)
    )
    return {key: count for key, count in result}


async def emails_by[T](
    db: AsyncSession, since: datetime, column: SQLColumnExpression[T]
) -> dict[T, int]:
    result = await db.execute(
        select(column, func.count()).where(ExtensionLinkEmail.created_at >= since).group_by(column)
    )
    return {key: count for key, count in result}


def ist_day(column: SQLColumnExpression[datetime]) -> SQLColumnExpression[date]:
    return cast(func.timezone("Asia/Kolkata", column), Date)


async def email_counts(db: AsyncSession, since: datetime) -> Row[int, int, int, int, int, int]:
    status = ExtensionLinkEmail.status
    result = await db.execute(
        select(
            func.count(),
            func.count(ExtensionLinkEmail.email.distinct()),
            func.count().filter(status == "sent"),
            func.count().filter(status == "failed"),
            func.count(ExtensionLinkEmail.opened_at),
            func.count(ExtensionLinkEmail.clicked_at),
        ).where(ExtensionLinkEmail.created_at >= since)
    )
    return result.one()


async def list_emails(
    db: AsyncSession,
    *,
    outcome: EmailOutcome | None,
    after: tuple[datetime, uuid.UUID] | None,
    limit: int,
) -> list[ExtensionLinkEmail]:
    row = ExtensionLinkEmail
    query = select(row).order_by(row.created_at.desc(), row.id.desc()).limit(limit)
    if outcome == "clicked":
        query = query.where(row.clicked_at.is_not(None))
    elif outcome == "opened":
        query = query.where(row.opened_at.is_not(None))
    elif outcome == "unopened":
        query = query.where(row.status == "sent", row.opened_at.is_(None))
    elif outcome == "failed":
        query = query.where(row.status == "failed")
    if after:
        query = query.where(tuple_(row.created_at, row.id) < after)
    return list(await db.scalars(query))
