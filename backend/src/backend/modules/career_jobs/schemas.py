import hashlib
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, computed_field

from backend.modules.career_jobs.fit import FitKind
from backend.modules.career_jobs.work_mode import WorkMode
from backend.modules.matches.schemas import SkillResult, Verdict


class CareerCompany(BaseModel):
    slug: str
    name: str
    # Jobs in India from the last collection; 0 also when it has not been read yet.
    job_count: int
    added: bool
    # The last read failed; its older jobs may still be listed.
    error: str | None


class CareerCompanyList(BaseModel):
    collected_at: datetime | None
    days: int
    companies: list[CareerCompany]


class CareerCompanyAdd(BaseModel):
    link: str = Field(min_length=8, max_length=500)


class ScoreBoost(BaseModel):
    """One skill that would raise this job's score if the user showed strong evidence for it."""

    name: str
    required: bool
    # Where the skill stands now: "partial" or "missing".
    verdict: Verdict
    # How many points the score would rise, worked out with the same maths as the score.
    points: int


def job_key(job_id: str) -> str:
    """A short, stable id for a job's public page; the stored id can hold any characters."""
    return hashlib.sha256(job_id.encode()).hexdigest()[:12]


class CareerJobRead(BaseModel):
    id: str
    company_slug: str
    company: str
    title: str
    url: str
    location: str
    places: list[str]
    work_mode: WorkMode
    posted_on: date | None
    first_seen: date
    # None when the posting names no skill we recognise, so it cannot be scored.
    score: int | None
    # The highest score experience allows for this job, or None when it does not limit it.
    score_cap: int | None
    fit: FitKind
    fit_note: str
    skill_results: list[SkillResult]
    # Biggest first; empty when no skill would raise the score.
    score_boosts: list[ScoreBoost]

    # Worked out from `id`, not stored, so rankings saved before it existed still load.
    @computed_field  # type: ignore[prop-decorator]
    @property
    def key(self) -> str:
        """The job's page on the website and in the dashboard."""
        return job_key(self.id)


class PlaceCount(BaseModel):
    name: str
    count: int


class WorkModeCount(BaseModel):
    mode: WorkMode
    count: int


class CareerJobPage(BaseModel):
    items: list[CareerJobRead]
    next_cursor: str | None
    # Jobs that pass every filter, across all pages.
    total: int
    # Every place the chosen companies' jobs are in, for the city filter.
    places: list[PlaceCount]
    # Every work mode among the chosen companies' jobs (in the chosen cities), for its filter.
    work_modes: list[WorkModeCount]
    collected_at: datetime | None
    # The user's experience the list was filtered by.
    candidate_years: float
    # How much of the current collection has been scored, 0 to 100.
    # 100 only when `items` is that finished list.
    scored_percent: int = Field(ge=0, le=100)
    # True while `items` is an older list for this profile and a newer one is still scoring.
    refreshing: bool


class SkillCount(BaseModel):
    name: str
    # How many of the jobs counted name this skill.
    jobs: int


class MarketRole(BaseModel):
    slug: str
    name: str
    jobs: int
    fresher_jobs: int
    skills: list[SkillCount]


class MarketCity(BaseModel):
    slug: str
    name: str
    jobs: int
    fresher_jobs: int


class MarketCityRole(BaseModel):
    city: str
    role: str
    jobs: int
    fresher_jobs: int


class MarketCompanyCity(BaseModel):
    slug: str
    jobs: int


class MarketCompany(BaseModel):
    slug: str
    name: str
    jobs: int
    fresher_jobs: int
    # Cities with its jobs, most jobs first.
    cities: list[MarketCompanyCity]
    skills: list[SkillCount]


class MarketCompanyRole(BaseModel):
    company: str
    company_name: str
    role: str
    jobs: int
    skills: list[SkillCount]


class JobMarket(BaseModel):
    """This week's public job listings, counted by role, city and company."""

    collected_at: datetime | None
    # True when no collection has finished for a while, so the jobs are older than `days`.
    stale: bool
    days: int
    total_jobs: int
    skills: list[SkillCount]
    roles: list[MarketRole]
    cities: list[MarketCity]
    city_roles: list[MarketCityRole]
    companies: list[MarketCompany]
    company_roles: list[MarketCompanyRole]


class MarketJob(BaseModel):
    # Names the job's own page on the website, with `slug` for a readable link.
    key: str
    slug: str
    title: str
    company: str
    company_slug: str
    location: str
    url: str
    posted_on: date | None
    first_seen: date
    min_years: float | None
    max_years: float | None


# schema.org's employmentType values that a job title can tell us.
EmploymentType = Literal["FULL_TIME", "PART_TIME", "CONTRACTOR", "INTERN"]


class MarketJobDetail(MarketJob):
    """One collected job, for its own public page."""

    description: str
    # City names, as the city filter shows them; "Remote" may be one.
    places: list[str]
    city_slugs: list[str]
    # None when the title is outside the roles the website counts.
    role_slug: str | None
    role_name: str | None
    fresher: bool
    work_mode: WorkMode
    # None when the title does not say; never guessed.
    employment_type: EmploymentType | None
    # The last day the job stays listed on the website.
    valid_through: date
    # The description is long enough for the page to be in search.
    indexable: bool
    # The technical skills the posting names, in its order; read by code, no model call.
    skills: list[str]


class MarketJobLink(BaseModel):
    """A job page for the sitemap."""

    key: str
    slug: str
    # The job's text never changes after it is first read, so this is also when it last changed.
    posted_on: date


class MarketJobPage(BaseModel):
    # Jobs that pass the filters; `items` is the newest of them.
    total: int
    items: list[MarketJob]


class SnapshotCount(BaseModel):
    slug: str
    name: str
    jobs: int
    fresher_jobs: int


class DaySnapshot(BaseModel):
    """One day's counts of the jobs open that day (posted in the last week)."""

    total_jobs: int
    skills: list[SkillCount]
    roles: list[SnapshotCount]
    cities: list[SnapshotCount]


class TrendMonth(BaseModel):
    # "2026-12"
    month: str
    days: int


class TrendSkill(BaseModel):
    name: str
    # Share of open jobs naming it, 0 to 1, averaged over the month's days.
    share: float
    # Points of share gained since the month before (0.03 = 3 points); None without one.
    change: float | None


class TrendGroup(BaseModel):
    """A role or city: jobs open on an average day of the month."""

    slug: str
    name: str
    jobs: int
    fresher_jobs: int
    # The same averages for the month before; None without one.
    previous_jobs: int | None
    # Growth since the month before, 0.25 = +25%; None without one or when too small.
    growth: float | None


class TrendReport(BaseModel):
    month: str
    # Days of the month with counts; the report exists only with enough of them.
    days: int
    previous_month: str | None
    # Jobs open on an average day, and the same for the month before.
    jobs: int
    previous_jobs: int | None
    skills: list[TrendSkill]
    roles: list[TrendGroup]
    cities: list[TrendGroup]
