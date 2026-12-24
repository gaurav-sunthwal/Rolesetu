"""Picks and scores the collected jobs for one user.

Every job passes the experience rule first (cheap), then is scored by the local
engine (no model call). Scores are kept per (user, profile version, collection
version). A finished ranking is saved in Postgres (`rankings`), so opening the
page shows it at once, also after a restart; the in-memory copy is only a
per-server shortcut, keyed by versions read from the database, so a change
made through another server is never missed.

When the profile or the collection changed, the person's last ranking stays up
while the new one is scored in the background. After each daily collection,
`prescore` scores it ahead of time for people who use the page.
"""

import asyncio
import base64
import binascii
import logging
import re
import uuid
from collections import Counter, OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.exceptions import (
    ConflictError,
    NotFoundError,
    RateLimitedError,
    ValidationFailedError,
)
from backend.db.session import get_sessionmaker
from backend.modules.career_jobs import market, rankings, store, trends
from backend.modules.career_jobs.collect import DAYS, catalog_companies, collect
from backend.modules.career_jobs.detect import detect_source
from backend.modules.career_jobs.fit import fit_for, outside_fit
from backend.modules.career_jobs.places import REMOTE
from backend.modules.career_jobs.rankings import Scored, scored_of
from backend.modules.career_jobs.repository import load_audience, same_job, tracked_urls
from backend.modules.career_jobs.schemas import (
    CareerCompany,
    CareerCompanyList,
    CareerJobPage,
    CareerJobRead,
    JobMarket,
    MarketJobDetail,
    MarketJobLink,
    MarketJobPage,
    PlaceCount,
    ScoreBoost,
    TrendMonth,
    TrendReport,
    WorkModeCount,
)
from backend.modules.career_jobs.store import StoredCompany, StoredJob
from backend.modules.career_jobs.work_mode import WorkMode, work_mode_of
from backend.modules.feature_usage import service as usage
from backend.modules.matches import scoring
from backend.modules.matches.local.engine import score_locally
from backend.modules.matches.schemas import SkillResult
from backend.modules.profiles.schemas import ProfileRead
from backend.modules.profiles.service import get_profile

logger = logging.getLogger(__name__)

# A user's scored list, kept for the last few users who opened the page.
_CACHE_SIZE = 32
_cache: OrderedDict[tuple[uuid.UUID, int, int], Scored] = OrderedDict()
# The last finished list for a user, kept so a new collection or profile can be
# scored without hiding the jobs they already had.
_previous: dict[uuid.UUID, Scored] = {}
# The day each user's visit was last noted, so it is written once a day at most.
_opened: dict[uuid.UUID, date] = {}
# Skills a posting must name, that we recognise, for its score to rank on its own.
WELL_EVIDENCED = 3


@dataclass
class _Run:
    """One in-progress scoring of a collection for one profile."""

    done: int
    total: int
    # Jobs scored so far, replaced as a whole so the page can read it safely.
    shown: Scored | None = None
    task: asyncio.Task[None] | None = None


# Scoring that has started and not finished, keyed like `_cache`.
_runs: dict[tuple[uuid.UUID, int, int], _Run] = {}


def invalidate_user_cache(user_id: uuid.UUID) -> None:
    """Drop a user's current scores so the next page scores against the new profile.

    Called when the profile changes. The last list stays up (as `_previous`)
    while the new one is scored, so the page is never empty meanwhile.
    """
    stale = [key for key in _cache if key[0] == user_id]
    for key in stale:
        del _cache[key]
    # Cancel any in-progress scoring too.
    stale_runs = [key for key in _runs if key[0] == user_id]
    for key in stale_runs:
        run = _runs.pop(key, None)
        if run and run.task:
            run.task.cancel()


# Reading a newly added company: one board API call, or a small Workday site.
ADD_TIMEOUT_SECONDS = 90
# Each added site is read every day for everyone, so adding is limited.
MAX_ADDS_PER_DAY = 5
MAX_ADDED_COMPANIES = 300


async def _companies(db: AsyncSession) -> dict[str, StoredCompany]:
    """The catalog plus companies users added, with each one's last read."""
    saved = {c.slug: c for c in await store.companies(db)}
    return {c.slug: saved.get(c.slug, c) for c in catalog_companies()} | {
        slug: c for slug, c in saved.items() if c.added
    }


async def list_companies(db: AsyncSession) -> CareerCompanyList:
    collection = await store.current(db)
    counts = Counter(job.company_slug for job in collection.jobs)
    companies = sorted((await _companies(db)).values(), key=lambda c: c.name.lower())
    return CareerCompanyList(
        collected_at=collection.collected_at,
        days=collection.days,
        companies=[
            CareerCompany(
                slug=c.slug,
                name=c.name,
                job_count=counts[c.slug],
                added=c.added,
                error=c.error,
            )
            for c in companies
        ],
    )


async def add_company(db: AsyncSession, link: str, *, user_id: uuid.UUID) -> CareerCompany:
    detected = detect_source(link)
    if detected is None:
        raise ValidationFailedError(
            "We can't read that careers site yet. Paste the link to the company's jobs page "
            "if it is hosted on Workday, Greenhouse, Lever, Ashby or SmartRecruiters "
            "(the address usually contains one of those names)."
        )
    token = re.sub(r"[^a-z0-9]+", "-", "-".join(detected.config.values()).lower()).strip("-")
    slug = f"{detected.kind}-{token}"[:80]
    # The same careers site may already be in the catalog under its own name.
    existing = next(
        (
            c
            for c in (await _companies(db)).values()
            if c.slug == slug or (c.kind == detected.kind and c.config == detected.config)
        ),
        None,
    )
    if existing is not None:
        jobs = (await store.job_counts(db)).get(existing.slug, 0)
        return CareerCompany(
            slug=existing.slug,
            name=existing.name,
            job_count=jobs,
            added=existing.added,
            error=existing.error,
        )

    since = datetime.now(UTC) - timedelta(days=1)
    if await store.added_by_since(db, user_id, since) >= MAX_ADDS_PER_DAY:
        raise RateLimitedError(
            f"You can add up to {MAX_ADDS_PER_DAY} companies a day. Try again tomorrow."
        )
    if await store.added_total(db) >= MAX_ADDED_COMPANIES:
        raise ValidationFailedError(
            "We can't follow more companies right now. Pick from the list instead."
        )

    company = StoredCompany(
        slug=slug,
        name=detected.suggested_name,
        kind=detected.kind,
        config=detected.config,
        added=True,
    )
    try:
        audience = await load_audience(db)
        read = await asyncio.wait_for(
            collect([company], audience=audience, added_by=user_id, keep_failures=False),
            timeout=ADD_TIMEOUT_SECONDS,
        )
    except TimeoutError as exc:
        raise ValidationFailedError(
            "That careers site took too long to read. Try again in a minute."
        ) from exc
    saved = read.companies[slug]
    if saved.error:
        raise ValidationFailedError(
            "We found the careers site but could not read its jobs. Check the link opens "
            "the company's job list, then try again."
        )
    return CareerCompany(
        slug=slug,
        name=saved.name,
        job_count=len(read.jobs.get(slug, [])),
        added=True,
        error=None,
    )


def candidate_years_of(profile: ProfileRead) -> float:
    periods = [(item.start, item.end) for item in profile.experience if item.start]
    return scoring.years_of_experience(periods, datetime.now(UTC).date())


def _score(
    profile: ProfileRead, job: StoredJob, candidate_years: float, *, keep_over: bool = False
) -> CareerJobRead | None:
    """None when the user's experience is well outside what the job wants, unless
    `keep_over`: a list leaves those jobs out, but a job's own page still scores it."""
    fit = fit_for(
        candidate_years,
        min_years=job.min_years,
        max_years=job.max_years,
        source=job.experience_source,
    )
    if fit is None:
        # fit_for only leaves out jobs that state their experience, so min_years is set.
        if not keep_over or job.min_years is None:
            return None
        fit = outside_fit(candidate_years, min_years=job.min_years, max_years=job.max_years)
    found = score_locally(profile, job.description, url=job.url)
    results = [
        SkillResult(
            name=item.name,
            required=item.required,
            verdict=item.verdict,
            evidence_label=item.evidence_label,
            evidence_text=item.evidence_text,
            reason=item.reason,
        )
        for item in found.judgements
    ]
    score: int | None = None
    cap: int | None = None
    boosts: list[ScoreBoost] = []
    if results:
        judged = [scoring.Judged(required=r.required, verdict=r.verdict) for r in results]
        raw = scoring.compute_score(judged)
        score, experience = scoring.check_experience(
            raw,
            required_min=job.min_years,
            required_max=job.max_years,
            source=job.experience_source,
            quote=job.experience_quote,
            candidate_years=candidate_years,
        )
        cap = scoring.score_cap(experience.status, experience.source)
        gains = scoring.score_gains(judged, current=score, cap=cap)
        boosts = sorted(
            (
                ScoreBoost(name=r.name, required=r.required, verdict=r.verdict, points=points)
                for r, points in zip(results, gains, strict=True)
                if points > 0
            ),
            key=lambda boost: (-boost.points, not boost.required, boost.name.lower()),
        )
    return CareerJobRead(
        id=job.id,
        company_slug=job.company_slug,
        company="",
        title=job.title,
        url=job.url,
        location=job.location,
        places=job.places,
        work_mode=work_mode_of(title=job.title, location=job.location, description=job.description),
        posted_on=job.posted_on,
        first_seen=job.first_seen,
        score=score,
        score_cap=cap,
        fit=fit.kind,
        fit_note=fit.note,
        skill_results=results,
        score_boosts=boosts,
    )


def _ranked(jobs: list[CareerJobRead]) -> list[CareerJobRead]:
    """A score from one or two recognised skills says little, so those jobs
    come after the ones with real evidence behind their score.
    """
    return sorted(
        jobs,
        key=lambda j: (
            j.score is None,
            len(j.skill_results) < WELL_EVIDENCED,
            -(j.score or 0),
            -(j.posted_on or j.first_seen).toordinal(),
        ),
    )


def score_all(
    profile: ProfileRead,
    jobs: list[StoredJob],
    names: dict[str, str],
    on_progress: Callable[[int, list[CareerJobRead]], None] | None = None,
) -> Scored:
    """Scores every job for one profile and ranks them. CPU work: run it in a thread."""
    years = candidate_years_of(profile)
    picked: list[CareerJobRead] = []
    for index, job in enumerate(jobs, start=1):
        scored = _score(profile, job, years)
        if scored is not None:
            picked.append(
                scored.model_copy(update={"company": names.get(job.company_slug, job.company_slug)})
            )
        if on_progress is not None and (index == 1 or index % 20 == 0 or index == len(jobs)):
            on_progress(index, picked)
    return scored_of(_ranked(picked))


async def names_of(db: AsyncSession, collection: store.Collection) -> dict[str, str]:
    """Every company the collection knows, so one since dropped from the catalog keeps its name."""
    return {c.slug: c.name for c in collection.companies} | {
        c.slug: c.name for c in (await _companies(db)).values()
    }


def _remember(key: tuple[uuid.UUID, int, int], scored: Scored) -> None:
    _cache[key] = scored
    _previous[key[0]] = scored
    while len(_cache) > _CACHE_SIZE:
        _cache.popitem(last=False)


async def _begin(
    db: AsyncSession, profile: ProfileRead, user_id: uuid.UUID, collection: store.Collection
) -> None:
    """Starts scoring this collection if it is not already scored or underway."""
    key = (user_id, profile.version, collection.version)
    if key in _cache or key in _runs:
        if key in _cache:
            _cache.move_to_end(key)
        return
    # Claim the slot before the first await, so two opens of the page start one scoring.
    run = _Run(done=0, total=0)
    _runs[key] = run
    try:
        names = await names_of(db, collection)
    except Exception:
        _runs.pop(key, None)
        raise
    jobs = list(collection.jobs)
    if not jobs:
        _remember(key, Scored([], {}))
        _runs.pop(key, None)
        return
    run.total = len(jobs)

    def progress(done: int, picked: list[CareerJobRead]) -> None:
        # The page reads these between jobs, so the percent and the list can move.
        run.done = done
        run.shown = scored_of(_ranked(picked))

    async def finish() -> None:
        try:
            # Scoring thousands of jobs is CPU work; keep the event loop free meanwhile.
            scored = await asyncio.to_thread(score_all, profile, jobs, names, progress)
            _remember(key, scored)
            await rankings.save(user_id, profile.version, collection.version, scored)
        except Exception:
            logger.exception("Scoring fresh jobs failed")
        finally:
            _runs.pop(key, None)

    run.task = asyncio.create_task(finish())


async def _restore(db: AsyncSession, key: tuple[uuid.UUID, int, int]) -> None:
    """Takes up the saved ranking: as current when it is for these versions, otherwise
    as the list shown while the new one is scored."""
    saved = await rankings.load(db, key[0])
    if saved is None:
        return
    if (saved.profile_version, saved.collection_version) == (key[1], key[2]):
        _remember(key, saved.scored)
    elif key[0] not in _previous:
        _previous[key[0]] = saved.scored


async def _note_opened(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Notes the visit once a day, so `prescore` knows who uses the page."""
    today = date.today()
    if _opened.get(user_id) != today:
        await rankings.mark_opened(db, user_id)
        _opened[user_id] = today


async def _details(
    db: AsyncSession,
    profile: ProfileRead,
    collection: store.Collection,
    scored: Scored,
    jobs: list[StoredJob],
) -> list[CareerJobRead]:
    """The full results for the jobs on the page, scoring the few a saved ranking lacks."""
    missing = [job for job in jobs if job.id not in scored.details]
    if missing:
        names = await names_of(db, collection)
        found = await asyncio.to_thread(score_all, profile, missing, names)
        scored.details.update(found.details)
    return [scored.details[job.id] for job in jobs if job.id in scored.details]


def _progress(key: tuple[uuid.UUID, int, int]) -> tuple[Scored, int, bool]:
    """The list to show, how much of the current scoring is done, and whether it is still going."""
    ready = _cache.get(key)
    if ready is not None:
        return ready, 100, False
    previous = _previous.get(key[0])
    run = _runs.get(key)
    # Stay under 100 until the finished list replaces this one.
    percent = 0 if run is None or run.total == 0 else min(99, run.done * 100 // run.total)
    # The last finished list stays up. Otherwise show whatever is already scored.
    shown = previous or (run.shown if run is not None and run.shown else Scored([], {}))
    return shown, percent, True


def _encode(offset: int) -> str:
    return base64.urlsafe_b64encode(str(offset).encode()).decode()


def _decode(cursor: str) -> int:
    try:
        return max(0, int(base64.urlsafe_b64decode(cursor.encode()).decode()))
    except (ValueError, binascii.Error) as exc:
        raise ValidationFailedError("Invalid cursor") from exc


async def list_jobs(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    companies: list[str],
    places: list[str],
    work_modes: list[WorkMode],
    include_stretch: bool,
    cursor: str | None,
    limit: int,
) -> CareerJobPage:
    profile = await get_profile(db, user_id=user_id)
    collection = await store.current(db)
    key = (user_id, profile.version, collection.version)
    if key not in _cache and key not in _runs:
        # Scored already, by an earlier server or ahead of time after the collection?
        await _restore(db, key)
    await _begin(db, profile, user_id, collection)
    await _note_opened(db, user_id)
    scored, percent, refreshing = _progress(key)
    since = date.today() - timedelta(days=collection.days or DAYS)
    by_id = {job.id: job for job in collection.jobs}

    chosen = set(companies)
    # A job the user applied to (or tracks already) is done; it is not shown again.
    tracked = await tracked_urls(db, user_id)
    # A saved ranking can name jobs collected since dropped; they are skipped.
    in_companies = [
        (ranked, job)
        for ranked in scored.ranked
        if (job := by_id.get(ranked.id)) is not None
        and same_job(job.url) not in tracked
        and (not chosen or job.company_slug in chosen)
        and (include_stretch or ranked.fit != "stretch")
        and (job.posted_on or job.first_seen) >= since
    ]
    # Remote is a work mode, filtered on its own, so the city filter leaves it out.
    counts = Counter(place for _, job in in_companies for place in job.places if place != REMOTE)
    wanted = set(places)
    in_places = [pair for pair in in_companies if not wanted or wanted & set(pair[1].places)]
    mode_counts = Counter(ranked.work_mode for ranked, _ in in_places)
    modes = set(work_modes)
    matching = [pair for pair in in_places if not modes or pair[0].work_mode in modes]

    start = _decode(cursor) if cursor else 0
    page = matching[start : start + limit]
    end = start + len(page)
    return CareerJobPage(
        items=await _details(db, profile, collection, scored, [job for _, job in page]),
        next_cursor=_encode(end) if end < len(matching) else None,
        total=len(matching),
        places=[PlaceCount(name=n, count=c) for n, c in counts.most_common()],
        work_modes=[WorkModeCount(mode=m, count=c) for m, c in mode_counts.most_common()],
        collected_at=collection.collected_at,
        candidate_years=candidate_years_of(profile),
        scored_percent=percent,
        refreshing=refreshing,
    )


NEW_FOR = timedelta(days=2)


async def best_jobs(
    db: AsyncSession, user_id: uuid.UUID, limit: int
) -> tuple[list[CareerJobRead], int]:
    """The best jobs for one person from their saved ranking (made by `prescore`), new
    ones first, and how many fit in all. Nothing when there is no saved ranking: the
    scoring is too heavy for the API's server. Same rules as the Fresh jobs page:
    no stretch roles, nothing applied to, nothing older than the collection window.
    """
    saved = await rankings.load(db, user_id)
    if saved is None:
        return [], 0
    profile = await get_profile(db, user_id=user_id)
    collection = await store.current(db)
    since = date.today() - timedelta(days=collection.days or DAYS)
    by_id = {job.id: job for job in collection.jobs}
    tracked = await tracked_urls(db, user_id)
    fitting = [
        job
        for ranked in saved.scored.ranked
        if ranked.fit != "stretch"
        and (job := by_id.get(ranked.id)) is not None
        and same_job(job.url) not in tracked
        and (job.posted_on or job.first_seen) >= since
    ]
    # The ranking is best first; a stable sort keeps that order within new and older.
    fresh_since = date.today() - NEW_FOR
    # One per company and title: big employers post the same role many times over.
    seen: set[tuple[str, str]] = set()
    picked: list[StoredJob] = []
    for job in sorted(fitting, key=lambda job: job.first_seen < fresh_since):
        same = (job.company_slug, " ".join(job.title.lower().split()))
        if same not in seen:
            seen.add(same)
            picked.append(job)
        if len(picked) == limit:
            break
    return await _details(db, profile, collection, saved.scored, picked), len(fitting)


async def job_market(db: AsyncSession) -> JobMarket:
    collection = await store.current(db)
    # Reading skills from every description is CPU work; keep it off the event loop.
    summary, _ = await asyncio.to_thread(market.market_for, collection)
    return summary


MARKET_WARM_SECONDS = 300


async def keep_market_warm() -> None:
    """Builds the job market summary before anyone asks for it: at startup, and
    within minutes of each new collection. Built on demand it took about a minute,
    longer than the website waits, so the job pages and sitemaps came up empty
    after every restart. A check with nothing new costs one small query.
    """
    sessions = get_sessionmaker()
    while True:
        try:
            async with sessions() as db:
                collection = await store.current(db)
            if market.built_for(collection) is None:
                await asyncio.to_thread(market.market_for, collection)
                logger.info(
                    "job market built ahead of requests", extra={"jobs": len(collection.jobs)}
                )
        except Exception:
            logger.exception(
                "Building the job market ahead of time failed; pages build it on demand"
            )
        await asyncio.sleep(MARKET_WARM_SECONDS)


async def market_jobs(
    db: AsyncSession,
    *,
    city: str | None,
    role: str | None,
    company: str | None,
    freshers: bool,
    limit: int,
    search: str | None = None,
    offset: int = 0,
) -> MarketJobPage:
    collection = await store.current(db)
    _, entries = await asyncio.to_thread(market.market_for, collection)
    return market.jobs_page(
        entries,
        city=city,
        role=role,
        company=company,
        freshers=freshers,
        limit=limit,
        search=search,
        offset=offset,
    )


async def market_job(db: AsyncSession, key: str) -> MarketJobDetail:
    collection = await store.current(db)
    _, entries = await asyncio.to_thread(market.market_for, collection)
    job = market.job_detail(entries, key, date.today())
    if job is None:
        raise NotFoundError("This job is no longer listed.")
    return job


async def job_fit(db: AsyncSession, *, user_id: uuid.UUID, key: str) -> CareerJobRead:
    """The user's score for one collected job, for its public page. Code only, no model call."""
    profile = await get_profile(db, user_id=user_id)
    # 409, so the page asks for a resume instead of showing every skill as missing.
    if profile.version == 0:
        raise ConflictError("Add your resume to see your score for this job.")
    collection = await store.current(db)
    _, entries = await asyncio.to_thread(market.market_for, collection)
    entry = next((item for item in entries if item.key == key), None)
    if entry is None:
        raise NotFoundError("This job is no longer listed.")
    scored = await asyncio.to_thread(
        _score, profile, entry.job, candidate_years_of(profile), keep_over=True
    )
    if scored is None:  # Never: keep_over always scores. Here for the type checker.
        raise NotFoundError("This job is no longer listed.")
    await usage.record("job_page", "fit", user_id=user_id, score=scored.score)
    return scored.model_copy(update={"company": entry.company})


async def market_job_links(db: AsyncSession) -> list[MarketJobLink]:
    collection = await store.current(db)
    _, entries = await asyncio.to_thread(market.market_for, collection)
    return market.job_links(entries, date.today())


async def trend_months(db: AsyncSession) -> list[TrendMonth]:
    return await trends.months(db, date.today())


async def trend_report(db: AsyncSession, month: str) -> TrendReport:
    report = await trends.month_report(db, month, date.today())
    if report is None:
        raise NotFoundError("There is no trend post for that month yet.")
    return report
