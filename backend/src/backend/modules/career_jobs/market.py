"""This week's collected jobs, counted for the public website.

The website's /jobs, /skills and /companies pages are built from this. Nothing
here is about a user: it counts public job listings by role, city and company,
and the skills their descriptions name, using the same skill dictionary as the
match score (no model call). Only catalog companies are counted, never sites
a user added.

The result is kept per collection version, like the scored lists in
`service`: the version is read from the database first, so another server's
newer collection is never missed.
"""

import re
import threading
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from backend.modules.career_jobs.collect import catalog_companies
from backend.modules.career_jobs.places import CITIES
from backend.modules.career_jobs.schemas import (
    EmploymentType,
    JobMarket,
    MarketCity,
    MarketCityRole,
    MarketCompany,
    MarketCompanyCity,
    MarketCompanyRole,
    MarketJob,
    MarketJobDetail,
    MarketJobLink,
    MarketJobPage,
    MarketRole,
    SkillCount,
)
from backend.modules.career_jobs.schemas import (
    job_key as job_key,
)
from backend.modules.career_jobs.store import KEEP_DAYS, Collection, StoredJob
from backend.modules.career_jobs.work_mode import work_mode_of
from backend.modules.matches.local.catalog import find_skills, in_dictionary
from backend.modules.matches.local.catalog_data import CATALOG

# Skills listed per role, and per company and role.
ROLE_SKILLS = 20
COMPANY_ROLE_SKILLS = 12
COMPANY_SKILLS = 15
# Skills shown on one job's page.
JOB_SKILLS = 20
OVERALL_SKILLS = 30
# A company and role pair with fewer jobs than this says nothing worth a page.
MIN_COMPANY_ROLE_JOBS = 2
# Jobs are collected daily; older than this and "posted this week" would not be true.
STALE_AFTER = timedelta(days=2)

# Only the dictionary's technical sections (languages to engineering practices) are
# counted: office, sales and HR skills like "Account management" come from boilerplate.
# "Software development" is left out because nearly every posting says it.
_TECH_PART = CATALOG.split("# --- office tools")[0]
TECH_SKILLS = frozenset(
    line.split("|")[0].strip().lstrip("!")
    for line in _TECH_PART.splitlines()
    if "|" in line and not line.strip().startswith("#")
) - {"Software development"}


@dataclass(frozen=True)
class Role:
    slug: str
    name: str
    pattern: re.Pattern[str]


def _role(slug: str, name: str, words: str) -> Role:
    return Role(slug, name, re.compile(rf"(?:{words})", re.IGNORECASE))


# Tried in order, specific first: "Full Stack Developer (React)" is full stack,
# "Machine Learning Engineer, Data Platform" is machine learning.
ROLES: tuple[Role, ...] = (
    _role("product-manager", "Product Manager", r"\bproduct (?:manager|owner)\b"),
    _role(
        "ui-ux-designer",
        "UI/UX Designer",
        r"\bui\s*/\s*ux\b|\bux\b|\bproduct designer\b|\binteraction designer\b|\bvisual designer\b",
    ),
    _role(
        "machine-learning-engineer",
        "Machine Learning Engineer",
        r"machine learning|\bml\b|\bmlops\b|\bai engineer|deep learning|\bapplied scientist\b|"
        r"\bgen ?ai\b|\bllm\b",
    ),
    _role("data-scientist", "Data Scientist", r"\bdata scien"),
    _role("data-engineer", "Data Engineer", r"\bdata engineer|\bbig data\b|\betl\b"),
    _role(
        "data-analyst",
        "Data Analyst",
        r"\b(?:data|business|product|reporting|bi) analyst\b|\banalytics engineer\b",
    ),
    _role(
        "devops-engineer",
        "DevOps Engineer",
        r"\bdev ?ops\b|\bsre\b|site reliability|\bplatform engineer|\bcloud engineer|"
        r"\binfrastructure engineer",
    ),
    _role(
        "security-engineer",
        "Security Engineer",
        r"\bsecurity (?:engineer|analyst)|\bcyber ?security\b|\bapplication security\b",
    ),
    _role(
        "qa-engineer",
        "QA Engineer",
        r"\bqa\b|\bquality (?:assurance|engineer)|\btest(?:ing)? (?:engineer|analyst)|\bsdet\b|"
        r"\bautomation test",
    ),
    _role(
        "mobile-developer",
        "Mobile Developer",
        r"\b(?:android|ios|mobile|flutter|react native)\b.*\b(?:developer|engineer)\b",
    ),
    _role("full-stack-developer", "Full Stack Developer", r"\bfull[\s-]?stack\b"),
    _role(
        "frontend-engineer",
        "Frontend Engineer",
        r"\bfront[\s-]?end\b|\bui (?:engineer|developer)\b|"
        r"\breact(?:\.?js)? (?:developer|engineer)\b",
    ),
    _role("backend-engineer", "Backend Engineer", r"\bback[\s-]?end\b"),
    _role(
        "software-engineer",
        "Software Engineer",
        r"\bsoftware\b|\bsde\b|\bdeveloper\b|\bprogrammer\b|\bmember of technical staff\b",
    ),
)
_ROLE_BY_SLUG = {role.slug: role for role in ROLES}


def role_of(title: str) -> Role | None:
    """The role a job title is counted under, or None for titles outside tech."""
    return next((role for role in ROLES if role.pattern.search(title)), None)


def slug_of(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


_CITY_SLUGS = {city: slug_of(city) for city in CITIES}


def is_fresher_job(job: StoredJob) -> bool:
    """Open to someone with at most a year of experience."""
    return job.experience_source == "fresher" or (job.min_years is not None and job.min_years <= 1)


def skills_named(description: str) -> list[str]:
    """The technical dictionary skills a posting names, each once, in the order it names them."""
    return list(
        dict.fromkeys(
            m.skill.name
            for m in find_skills(description)
            if in_dictionary(m.skill) and m.skill.name in TECH_SKILLS
        )
    )


def skills_in(description: str) -> frozenset[str]:
    return frozenset(skills_named(description))


# Only what the title itself says. A description's "full-time" is often boilerplate
# about the team, so anything unclear is left out rather than guessed.
_EMPLOYMENT: tuple[tuple[EmploymentType, re.Pattern[str]], ...] = (
    ("INTERN", re.compile(r"\bintern(?:ship)?\b|\btrainee\b", re.I)),
    ("CONTRACTOR", re.compile(r"\bcontract(?:or|ual)?\b|\bfreelance\b", re.I)),
    ("PART_TIME", re.compile(r"\bpart[\s-]?time\b", re.I)),
    ("FULL_TIME", re.compile(r"\bfull[\s-]?time\b|\bpermanent\b", re.I)),
)


def employment_type_of(title: str) -> EmploymentType | None:
    return next((kind for kind, pattern in _EMPLOYMENT if pattern.search(title)), None)


# A posting shorter than this is a stub: its page is shown but kept out of search.
MIN_DESCRIPTION = 200


def valid_through(job: StoredJob) -> date:
    """The day the job leaves our pages: collection drops it KEEP_DAYS after it was posted."""
    return (job.posted_on or job.first_seen) + timedelta(days=KEEP_DAYS)


@dataclass(frozen=True)
class Entry:
    job: StoredJob
    key: str
    company_slug: str
    company: str
    role: Role | None
    city_slugs: tuple[str, ...]
    fresher: bool
    skills: frozenset[str]


def entries_of(collection: Collection) -> list[Entry]:
    names = {c.slug: c.name for c in catalog_companies()}
    return [
        Entry(
            job=job,
            key=job_key(job.id),
            company_slug=job.company_slug,
            company=names[job.company_slug],
            role=role_of(job.title),
            city_slugs=tuple(_CITY_SLUGS[p] for p in job.places if p in _CITY_SLUGS),
            fresher=is_fresher_job(job),
            skills=skills_in(job.description),
        )
        for job in collection.jobs
        if job.company_slug in names
    ]


def _top(entries: Iterable[Entry], count: int) -> list[SkillCount]:
    counts = Counter(skill for entry in entries for skill in entry.skills)
    # Most jobs first; ties alphabetically so the order is stable between builds.
    ranked = sorted(counts.items(), key=lambda item: (-item[1], item[0].lower()))
    return [SkillCount(name=name, jobs=jobs) for name, jobs in ranked[:count]]


def summarise(collection: Collection, entries: list[Entry]) -> JobMarket:
    by_role: dict[str, list[Entry]] = defaultdict(list)
    by_city: dict[str, list[Entry]] = defaultdict(list)
    by_city_role: dict[tuple[str, str], list[Entry]] = defaultdict(list)
    by_company: dict[str, list[Entry]] = defaultdict(list)
    by_company_role: dict[tuple[str, str], list[Entry]] = defaultdict(list)
    for entry in entries:
        by_company[entry.company_slug].append(entry)
        for city in entry.city_slugs:
            by_city[city].append(entry)
        if entry.role is None:
            continue
        by_role[entry.role.slug].append(entry)
        by_company_role[(entry.company_slug, entry.role.slug)].append(entry)
        for city in entry.city_slugs:
            by_city_role[(city, entry.role.slug)].append(entry)

    def freshers(group: list[Entry]) -> int:
        return sum(entry.fresher for entry in group)

    city_names = {slug: city for city, slug in _CITY_SLUGS.items()}
    return JobMarket(
        collected_at=collection.collected_at,
        stale=False,
        days=collection.days,
        total_jobs=len(entries),
        skills=_top(entries, OVERALL_SKILLS),
        roles=[
            MarketRole(
                slug=slug,
                name=_ROLE_BY_SLUG[slug].name,
                jobs=len(group),
                fresher_jobs=freshers(group),
                skills=_top(group, ROLE_SKILLS),
            )
            for slug, group in sorted(by_role.items(), key=lambda item: -len(item[1]))
        ],
        cities=[
            MarketCity(
                slug=slug, name=city_names[slug], jobs=len(group), fresher_jobs=freshers(group)
            )
            for slug, group in sorted(by_city.items(), key=lambda item: -len(item[1]))
        ],
        city_roles=[
            MarketCityRole(city=city, role=role, jobs=len(group), fresher_jobs=freshers(group))
            for (city, role), group in sorted(by_city_role.items(), key=lambda item: -len(item[1]))
        ],
        companies=[
            MarketCompany(
                slug=slug,
                name=group[0].company,
                jobs=len(group),
                fresher_jobs=freshers(group),
                cities=[
                    MarketCompanyCity(slug=city, jobs=jobs)
                    for city, jobs in Counter(
                        city for entry in group for city in entry.city_slugs
                    ).most_common()
                ],
                skills=_top(group, COMPANY_SKILLS),
            )
            for slug, group in sorted(by_company.items(), key=lambda item: -len(item[1]))
        ],
        company_roles=[
            MarketCompanyRole(
                company=company,
                company_name=group[0].company,
                role=role,
                jobs=len(group),
                skills=_top(group, COMPANY_ROLE_SKILLS),
            )
            for (company, role), group in sorted(
                by_company_role.items(), key=lambda item: -len(item[1])
            )
            if len(group) >= MIN_COMPANY_ROLE_JOBS
        ],
    )


def jobs_page(
    entries: list[Entry],
    *,
    city: str | None,
    role: str | None,
    company: str | None,
    freshers: bool,
    limit: int,
    search: str | None = None,
    offset: int = 0,
) -> MarketJobPage:
    words = (search or "").lower().split()
    chosen = [
        entry
        for entry in entries
        if all(word in f"{entry.job.title} {entry.company}".lower() for word in words)
        and (city is None or city in entry.city_slugs)
        and (role is None or (entry.role is not None and entry.role.slug == role))
        and (company is None or entry.company_slug == company)
        and (not freshers or entry.fresher)
    ]
    chosen.sort(key=lambda entry: entry.job.posted_on or entry.job.first_seen, reverse=True)
    return MarketJobPage(
        total=len(chosen),
        items=[_listed(entry) for entry in chosen[offset : offset + limit]],
    )


def _listed(entry: Entry) -> MarketJob:
    return MarketJob(
        key=entry.key,
        slug=job_slug(entry),
        title=entry.job.title,
        company=entry.company,
        company_slug=entry.company_slug,
        location=entry.job.location,
        url=entry.job.url,
        posted_on=entry.job.posted_on,
        first_seen=entry.job.first_seen,
        min_years=entry.job.min_years,
        max_years=entry.job.max_years,
        work_mode=work_mode_of(
            title=entry.job.title, location=entry.job.location, description=entry.job.description
        ),
        skills=skills_named(entry.job.description)[:JOB_SKILLS],
    )


def job_slug(entry: Entry) -> str:
    return slug_of(f"{entry.job.title} {entry.company}")[:80].strip("-")


def indexable_jobs(entries: list[Entry], today: date) -> list[Entry]:
    """Jobs whose pages belong in search: still listed and with a real description. Newest first."""
    chosen = [
        entry
        for entry in entries
        if len(entry.job.description) >= MIN_DESCRIPTION and valid_through(entry.job) >= today
    ]
    chosen.sort(key=lambda entry: entry.job.posted_on or entry.job.first_seen, reverse=True)
    return chosen


def job_links(entries: list[Entry], today: date) -> list[MarketJobLink]:
    return [
        MarketJobLink(
            key=entry.key,
            slug=job_slug(entry),
            posted_on=entry.job.posted_on or entry.job.first_seen,
        )
        for entry in indexable_jobs(entries, today)
    ]


def job_detail(entries: list[Entry], key: str, today: date) -> MarketJobDetail | None:
    """One job for its own public page, or None when it is no longer collected
    or is past the day collection drops it (the drop runs once a day)."""
    entry = next((entry for entry in entries if entry.key == key), None)
    if entry is None or valid_through(entry.job) < today:
        return None
    job = entry.job
    return MarketJobDetail(
        **_listed(entry).model_dump(),
        description=job.description,
        places=job.places,
        city_slugs=list(entry.city_slugs),
        role_slug=entry.role.slug if entry.role else None,
        role_name=entry.role.name if entry.role else None,
        fresher=entry.fresher,
        employment_type=employment_type_of(job.title),
        valid_through=valid_through(job),
        indexable=len(job.description) >= MIN_DESCRIPTION,
    )


# The last built market, for one collection version.
_built: tuple[int, JobMarket, list[Entry]] | None = None
# Pages load in parallel threads; one builds the summary while the rest wait for it.
_building = threading.Lock()


def is_stale(collected_at: datetime | None, now: datetime) -> bool:
    return collected_at is None or now - collected_at > STALE_AFTER


def built_for(collection: Collection) -> JobMarket | None:
    """The summary if it is already built for this collection; never builds it."""
    held = _built
    return held[1] if held is not None and held[0] == collection.version else None


def market_for(collection: Collection) -> tuple[JobMarket, list[Entry]]:
    global _built
    with _building:
        if _built is None or _built[0] != collection.version:
            entries = entries_of(collection)
            _built = (collection.version, summarise(collection, entries), entries)
    # Staleness depends on today, so it is worked out on every call, not cached.
    stale = is_stale(collection.collected_at, datetime.now(UTC))
    return _built[1].model_copy(update={"stale": stale}), _built[2]
