"""The admin Features page: how the ATS checker and the job pages are used.

Signed-out people are told apart only by a hash of their address, so two people
on one Wi-Fi count as one and one person on mobile data may count as several.
"""

from collections import Counter
from datetime import UTC, date, datetime, timedelta

from pydantic import BaseModel
from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.feature_usage.models import FeatureEvent
from backend.modules.users.models import User
from backend.modules.visits.models import SiteVisit


class Count(BaseModel):
    label: str
    count: int


class FeatureDay(BaseModel):
    day: date
    ats_signed_out: int = 0
    ats_signed_in: int = 0
    job_scores: int = 0
    job_shares: int = 0
    job_applies: int = 0


class AtsUsage(BaseModel):
    checks: int
    signed_out_checks: int
    signed_in_checks: int
    # Different people: hashed addresses signed out, accounts signed in.
    signed_out_people: int
    signed_in_people: int
    # How many people checked once, 2-3 times, 4-5 times, 6 or more.
    repeat: list[Count]
    most_by_one_person: int
    average_score: float | None
    from_pdf: int
    from_text: int
    # Checks that could not run, by why: "too_little_text", "not_a_pdf", "too_large",
    # "not_a_resume".
    failed: list[Count]
    limit_hits_signed_out: int
    limit_hits_free: int
    limit_hits_pro: int
    signup_clicks: int
    signups: int
    fix_all_uses: int
    fix_all_people: int


class JobPageUsage(BaseModel):
    # Visitors whose first page that day was a job page, and of those, from search.
    landed: int
    landed_from_search: int
    signin_clicks: int
    signups: int
    scores_shown: int
    scored_people: int
    applies: int
    shares: int


class FeatureReport(BaseModel):
    days: int
    ats: AtsUsage
    job_pages: JobPageUsage
    daily: list[FeatureDay]


REPEAT_BUCKETS = ((1, 1, "Once"), (2, 3, "2–3 times"), (4, 5, "4–5 times"), (6, None, "6+ times"))


def repeat_counts(per_person: list[int]) -> list[Count]:
    """How many people used a feature once, 2-3 times... (each bucket, even when empty)."""
    return [
        Count(
            label=label,
            count=sum(1 for n in per_person if n >= low and (high is None or n <= high)),
        )
        for low, high, label in REPEAT_BUCKETS
    ]


async def feature_report(db: AsyncSession, *, days: int) -> FeatureReport:
    today = datetime.now(UTC).date()
    since_day = today - timedelta(days=days - 1)
    since = datetime.combine(since_day, datetime.min.time(), tzinfo=UTC)
    recent = FeatureEvent.created_at >= since

    # shortcut: counts in Python from every event in the period; move the sums into SQL
    # once a 90-day period holds more than ~100k events.
    rows = (
        await db.execute(
            select(
                FeatureEvent.feature,
                FeatureEvent.action,
                FeatureEvent.detail,
                FeatureEvent.score,
                FeatureEvent.user_id,
                FeatureEvent.client_hash,
                cast(FeatureEvent.created_at, Date),
            ).where(recent)
        )
    ).all()

    ats_checks = [r for r in rows if r.feature == "ats" and r.action == "check"]
    signed_in = [r for r in ats_checks if r.user_id is not None]
    signed_out = [r for r in ats_checks if r.user_id is None]
    per_person = Counter(str(r.user_id or r.client_hash) for r in ats_checks)
    scores = [r.score for r in ats_checks if r.score is not None]

    def count(feature: str, action: str, detail: str | None = None) -> int:
        return sum(
            1
            for r in rows
            if r.feature == feature
            and r.action == action
            and (detail is None or r.detail == detail)
        )

    def people(feature: str, action: str) -> int:
        return len(
            {
                str(r.user_id or r.client_hash)
                for r in rows
                if r.feature == feature and r.action == action
            }
        )

    signups = dict(
        (
            await db.execute(
                select(User.signup_via, func.count())
                .where(User.created_at >= since, User.signup_via.is_not(None))
                .group_by(User.signup_via)
            )
        ).all()
    )
    job_landing = SiteVisit.landing.like("/jobs/view/%")
    landed, landed_from_search = (
        await db.execute(
            select(
                func.count(),
                func.count().filter(SiteVisit.channel == "search"),
            ).where(SiteVisit.day >= since_day, job_landing)
        )
    ).one()

    failed = Counter(
        r.detail or "unknown" for r in rows if r.feature == "ats" and r.action == "failed"
    )
    ats = AtsUsage(
        checks=len(ats_checks),
        signed_out_checks=len(signed_out),
        signed_in_checks=len(signed_in),
        signed_out_people=len({r.client_hash for r in signed_out}),
        signed_in_people=len({r.user_id for r in signed_in}),
        repeat=repeat_counts(list(per_person.values())),
        most_by_one_person=max(per_person.values(), default=0),
        average_score=round(sum(scores) / len(scores), 1) if scores else None,
        from_pdf=sum(1 for r in ats_checks if r.detail == "pdf"),
        from_text=sum(1 for r in ats_checks if r.detail == "text"),
        failed=[Count(label=label, count=n) for label, n in failed.most_common()],
        limit_hits_signed_out=sum(
            1 for r in rows if r.feature == "ats" and r.action == "limit" and r.user_id is None
        ),
        limit_hits_free=sum(
            1
            for r in rows
            if r.feature == "ats" and r.action == "limit" and r.user_id and r.detail == "free"
        ),
        limit_hits_pro=count("ats", "limit", "pro"),
        signup_clicks=count("ats", "signup_click"),
        signups=signups.get("ats-checker", 0),
        fix_all_uses=count("resume_editor", "fix_all"),
        fix_all_people=people("resume_editor", "fix_all"),
    )
    job_pages = JobPageUsage(
        landed=landed,
        landed_from_search=landed_from_search,
        signin_clicks=count("job_page", "signin_click"),
        signups=signups.get("job-page", 0),
        scores_shown=count("job_page", "fit"),
        scored_people=people("job_page", "fit"),
        applies=count("job_page", "apply"),
        shares=count("job_page", "share"),
    )

    daily = {
        since_day + timedelta(days=i): FeatureDay(day=since_day + timedelta(days=i))
        for i in range(days)
    }
    fields = {
        ("job_page", "fit"): "job_scores",
        ("job_page", "share"): "job_shares",
        ("job_page", "apply"): "job_applies",
    }
    for r in rows:
        day = daily.get(r[6])
        if day is None:
            continue
        if r.feature == "ats" and r.action == "check":
            name = "ats_signed_in" if r.user_id else "ats_signed_out"
        elif (field := fields.get((r.feature, r.action))) is not None:
            name = field
        else:
            continue
        setattr(day, name, getattr(day, name) + 1)

    return FeatureReport(days=days, ats=ats, job_pages=job_pages, daily=list(daily.values()))
