"""Monthly trend posts, built from one snapshot of the job counts per day.

Every number in a post is an average over the month's daily snapshots: jobs
open on an average day, and the share of them naming a skill. No model writes
anything; the website words the numbers with fixed sentences.
"""

from collections import defaultdict
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db.session import get_sessionmaker
from backend.modules.career_jobs import market, store
from backend.modules.career_jobs.models import MarketSnapshot
from backend.modules.career_jobs.schemas import (
    DaySnapshot,
    JobMarket,
    SnapshotCount,
    TrendGroup,
    TrendMonth,
    TrendReport,
    TrendSkill,
)

# A month is posted only with counts for this many of its days.
MIN_DAYS = 20
# Growth is only worked out for groups this big on an average day; smaller ones swing wildly.
MIN_GROWTH_JOBS = 20
SKILLS_SHOWN = 15
SNAPSHOT_SKILLS = 30


def snapshot_of(market: JobMarket) -> DaySnapshot:
    return DaySnapshot(
        total_jobs=market.total_jobs,
        skills=market.skills[:SNAPSHOT_SKILLS],
        roles=[
            SnapshotCount(slug=r.slug, name=r.name, jobs=r.jobs, fresher_jobs=r.fresher_jobs)
            for r in market.roles
        ],
        cities=[
            SnapshotCount(slug=c.slug, name=c.name, jobs=c.jobs, fresher_jobs=c.fresher_jobs)
            for c in market.cities
        ],
    )


def month_of(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def previous_month(month: str) -> str:
    first = date.fromisoformat(f"{month}-01")
    return month_of(first - timedelta(days=1))


def _average(values: Iterable[float], days: int) -> float:
    return sum(values) / days


def _groups(days: list[DaySnapshot], pick: str) -> dict[str, tuple[str, float, float]]:
    """slug -> (name, average jobs, average fresher jobs); a day without the group counts 0."""
    totals: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    names: dict[str, str] = {}
    for day in days:
        for group in getattr(day, pick):
            names[group.slug] = group.name
            totals[group.slug][0] += group.jobs
            totals[group.slug][1] += group.fresher_jobs
    return {
        slug: (names[slug], jobs / len(days), fresh / len(days))
        for slug, (jobs, fresh) in totals.items()
    }


def _skill_shares(days: list[DaySnapshot]) -> dict[str, float]:
    shares: dict[str, float] = defaultdict(float)
    for day in days:
        for skill in day.skills:
            if day.total_jobs:
                shares[skill.name] += skill.jobs / day.total_jobs
    return {name: share / len(days) for name, share in shares.items()}


def _trend_groups(
    now: dict[str, tuple[str, float, float]], before: dict[str, tuple[str, float, float]] | None
) -> list[TrendGroup]:
    groups = []
    for slug, (name, jobs, fresh) in now.items():
        old = before.get(slug) if before is not None else None
        growth = (
            (jobs - old[1]) / old[1]
            if old is not None and min(jobs, old[1]) >= MIN_GROWTH_JOBS
            else None
        )
        groups.append(
            TrendGroup(
                slug=slug,
                name=name,
                jobs=round(jobs),
                fresher_jobs=round(fresh),
                previous_jobs=round(old[1])
                if old is not None
                else (0 if before is not None else None),
                growth=round(growth, 3) if growth is not None else None,
            )
        )
    return sorted(groups, key=lambda group: -group.jobs)


def report(month: str, days: list[DaySnapshot], before: list[DaySnapshot] | None) -> TrendReport:
    """The month's averages, compared with the month before when it has enough days too."""
    if before is not None and len(before) < MIN_DAYS:
        before = None
    shares = _skill_shares(days)
    old_shares = _skill_shares(before) if before else None
    top = sorted(shares.items(), key=lambda item: (-item[1], item[0].lower()))[:SKILLS_SHOWN]
    return TrendReport(
        month=month,
        days=len(days),
        previous_month=previous_month(month) if before else None,
        jobs=round(_average((day.total_jobs for day in days), len(days))),
        previous_jobs=round(_average((d.total_jobs for d in before), len(before)))
        if before
        else None,
        skills=[
            TrendSkill(
                name=name,
                share=round(share, 4),
                change=round(share - old_shares.get(name, 0.0), 4)
                if old_shares is not None
                else None,
            )
            for name, share in top
        ],
        roles=_trend_groups(_groups(days, "roles"), _groups(before, "roles") if before else None),
        cities=_trend_groups(
            _groups(days, "cities"), _groups(before, "cities") if before else None
        ),
    )


async def save_snapshot(db: AsyncSession, day: date, market: JobMarket) -> None:
    """Saves the day's counts; a second collection on the same day replaces them."""
    data = snapshot_of(market).model_dump(mode="json")
    statement = pg_insert(MarketSnapshot).values(day=day, data=data)
    await db.execute(
        statement.on_conflict_do_update(
            index_elements=[MarketSnapshot.day], set_={"data": statement.excluded.data}
        )
    )


async def record_today() -> None:
    """Saves today's counts (India's date), after a collection. Not while the jobs are stale."""
    async with get_sessionmaker()() as db:
        collection = await store.current(db)
        if market.is_stale(collection.collected_at, datetime.now(UTC)):
            return
        summary, _ = market.market_for(collection)
        await save_snapshot(db, datetime.now(ZoneInfo("Asia/Kolkata")).date(), summary)
        await db.commit()


async def _days(db: AsyncSession, month: str) -> list[DaySnapshot]:
    first = date.fromisoformat(f"{month}-01")
    after = (first + timedelta(days=32)).replace(day=1)
    rows = await db.scalars(
        select(MarketSnapshot).where(MarketSnapshot.day >= first, MarketSnapshot.day < after)
    )
    return [DaySnapshot.model_validate(row.data) for row in rows]


async def months(db: AsyncSession, today: date) -> list[TrendMonth]:
    """Finished months with enough days for a post, newest first."""
    rows = await db.scalars(select(MarketSnapshot.day))
    counts: dict[str, int] = defaultdict(int)
    for day in rows:
        counts[month_of(day)] += 1
    current = month_of(today)
    return [
        TrendMonth(month=month, days=days)
        for month, days in sorted(counts.items(), reverse=True)
        if month != current and days >= MIN_DAYS
    ]


async def month_report(db: AsyncSession, month: str, today: date) -> TrendReport | None:
    """None for a month still running or without enough days."""
    if month >= month_of(today):
        return None
    days = await _days(db, month)
    if len(days) < MIN_DAYS:
        return None
    return report(month, days, await _days(db, previous_month(month)) or None)
