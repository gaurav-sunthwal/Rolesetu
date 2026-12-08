"""Each user's scored Fresh jobs, saved in Postgres.

Scoring every collected job takes minutes, so it is done once per profile and
collection and saved here. Opening the page reads the saved ranking instead of
scoring again, also after a restart or on another server. Only the first
`TOP_SAVED` jobs keep their full results (skills and evidence); any other job a
filter brings onto the page is scored on its own when shown.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db.session import get_sessionmaker
from backend.modules.career_jobs.fit import FitKind
from backend.modules.career_jobs.models import CareerJobRanking
from backend.modules.career_jobs.schemas import CareerJobRead
from backend.modules.career_jobs.work_mode import WorkMode

# shortcut: full results only for the first 200 jobs (~600 KB a user before Postgres
# compresses it); raise it if people often filter to jobs further down and wait for them.
TOP_SAVED = 200


@dataclass(frozen=True)
class Ranked:
    """One job's place in a user's list, with what the page filters by."""

    id: str
    fit: FitKind
    work_mode: WorkMode


@dataclass
class Scored:
    ranked: list[Ranked]
    # Full results by job id: every job when scored on this server, the first
    # TOP_SAVED when read back. Shown jobs missing from it are scored then.
    details: dict[str, CareerJobRead]


@dataclass(frozen=True)
class Saved:
    profile_version: int
    collection_version: int
    scored: Scored


def scored_of(jobs: list[CareerJobRead]) -> Scored:
    """A ranked list (best first) as the page keeps it."""
    return Scored(
        ranked=[Ranked(job.id, job.fit, job.work_mode) for job in jobs],
        details={job.id: job for job in jobs},
    )


def to_columns(scored: Scored) -> tuple[list[list[str]], list[dict[str, object]]]:
    top = [scored.details[r.id] for r in scored.ranked[:TOP_SAVED] if r.id in scored.details]
    return (
        [[r.id, r.fit, r.work_mode] for r in scored.ranked],
        [job.model_dump(mode="json") for job in top],
    )


def from_columns(ranked: list[list[str]], top: list[dict[str, object]]) -> Scored:
    details = [CareerJobRead.model_validate(job) for job in top]
    return Scored(
        ranked=[Ranked(id_, fit, mode) for id_, fit, mode in ranked],  # type: ignore[arg-type]
        details={job.id: job for job in details},
    )


async def load(db: AsyncSession, user_id: uuid.UUID) -> Saved | None:
    row = await db.get(CareerJobRanking, user_id)
    if row is None:
        return None
    return Saved(row.profile_version, row.collection_version, from_columns(row.ranked, row.top))


async def save(
    user_id: uuid.UUID, profile_version: int, collection_version: int, scored: Scored
) -> None:
    """Saves a finished ranking in its own session (scoring ends after the request
    that started it). Never replaces a ranking scored from newer versions."""
    ranked, top = to_columns(scored)
    statement = pg_insert(CareerJobRanking).values(
        user_id=user_id,
        profile_version=profile_version,
        collection_version=collection_version,
        ranked=ranked,
        top=top,
    )
    excluded = statement.excluded
    async with get_sessionmaker()() as db:
        await db.execute(
            statement.on_conflict_do_update(
                index_elements=[CareerJobRanking.user_id],
                set_={
                    "profile_version": excluded.profile_version,
                    "collection_version": excluded.collection_version,
                    "ranked": excluded.ranked,
                    "top": excluded.top,
                    "updated_at": func.now(),
                },
                where=tuple_(excluded.profile_version, excluded.collection_version)
                >= tuple_(CareerJobRanking.profile_version, CareerJobRanking.collection_version),
            )
        )
        await db.commit()


async def mark_opened(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(
        update(CareerJobRanking)
        .where(CareerJobRanking.user_id == user_id)
        .values(opened_at=func.now())
    )


async def recently_opened(db: AsyncSession, since: datetime) -> list[tuple[uuid.UUID, int, int]]:
    """People who opened Fresh jobs since `since`, latest first, with what their ranking is from."""
    rows = await db.execute(
        select(
            CareerJobRanking.user_id,
            CareerJobRanking.profile_version,
            CareerJobRanking.collection_version,
        )
        .where(CareerJobRanking.opened_at >= since)
        .order_by(CareerJobRanking.opened_at.desc())
    )
    return [(user_id, profile, collection) for user_id, profile, collection in rows.tuples()]
