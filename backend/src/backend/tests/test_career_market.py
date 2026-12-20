"""Counting this week's jobs for the public jobs and skills pages. No database."""

import asyncio
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest

from backend.modules.career_jobs import market
from backend.modules.career_jobs.schemas import MarketJobPage
from backend.modules.career_jobs.store import Collection, StoredJob


def _job(
    n: int,
    title: str,
    *,
    company: str = "google",
    places: tuple[str, ...] = ("Pune",),
    description: str = "",
    min_years: float | None = None,
    source: str | None = None,
    posted: date | None = None,
) -> StoredJob:
    return StoredJob(
        id=f"{company}:{n}",
        company_slug=company,
        title=title,
        url=f"https://careers.example.com/{n}",
        location=", ".join(places),
        places=list(places),
        posted_on=posted,
        first_seen=date(2026, 12, 1),
        description=description,
        min_years=min_years,
        max_years=None,
        experience_source=source,
        experience_quote=None,
    )


@pytest.mark.parametrize(
    ("title", "role"),
    [
        ("Senior Frontend Engineer", "frontend-engineer"),
        ("Full Stack Developer (React)", "full-stack-developer"),
        ("Software Engineer II, Backend", "backend-engineer"),
        ("Machine Learning Engineer, Data Platform", "machine-learning-engineer"),
        ("SDE 1", "software-engineer"),
        ("Android Developer", "mobile-developer"),
        ("Product Manager", "product-manager"),
        ("Sales Executive", None),
    ],
)
def test_titles_are_counted_under_one_role(title: str, role: str | None) -> None:
    found = market.role_of(title)
    assert (found.slug if found else None) == role


def test_a_fresher_job_is_one_open_to_a_year_or_less() -> None:
    assert market.is_fresher_job(_job(1, "SDE", min_years=0))
    assert market.is_fresher_job(_job(1, "SDE", source="fresher"))
    assert not market.is_fresher_job(_job(1, "SDE", min_years=3))
    assert not market.is_fresher_job(_job(1, "SDE"))


def test_counts_roles_cities_skills_and_leaves_out_added_companies() -> None:
    jobs = [
        _job(
            1,
            "Frontend Engineer",
            description="React, TypeScript and account management",
            min_years=0,
        ),
        _job(2, "Frontend Engineer", description="React", places=("Pune", "Bengaluru")),
        _job(3, "Sales Executive", places=("Mumbai",)),
        # A site a user added: public pages count catalog companies only.
        _job(4, "Frontend Engineer", company="workday-someone", description="React"),
    ]
    entries = market.entries_of(Collection(version=1, jobs=jobs))
    summary = market.summarise(Collection(version=1, jobs=jobs), entries)

    assert summary.total_jobs == 3
    [role] = summary.roles
    assert (role.slug, role.jobs, role.fresher_jobs) == ("frontend-engineer", 2, 1)
    assert role.skills[0].name == "React" and role.skills[0].jobs == 2
    # Non-technical dictionary skills are not counted on the public pages.
    assert "Account management" not in {skill.name for skill in role.skills}
    assert {c.slug: c.jobs for c in summary.cities} == {"pune": 2, "bengaluru": 1, "mumbai": 1}
    assert {(c.city, c.role, c.jobs) for c in summary.city_roles} == {
        ("pune", "frontend-engineer", 2),
        ("bengaluru", "frontend-engineer", 1),
    }
    [pair] = summary.company_roles
    assert (pair.company, pair.role, pair.jobs) == ("google", "frontend-engineer", 2)
    # The company hub: every job of the company, tech role or not.
    [company] = summary.companies
    assert (company.slug, company.jobs, company.fresher_jobs) == ("google", 3, 1)
    assert [(c.slug, c.jobs) for c in company.cities] == [
        ("pune", 2),
        ("bengaluru", 1),
        ("mumbai", 1),
    ]
    assert [skill.name for skill in company.skills] == ["React", "TypeScript"]


def test_jobs_page_filters_and_lists_newest_first() -> None:
    jobs = [
        _job(1, "Frontend Engineer", posted=date(2026, 12, 1), min_years=0),
        _job(2, "Frontend Engineer", posted=date(2026, 12, 3), min_years=4),
        _job(3, "Backend Engineer", posted=date(2026, 12, 4)),
    ]
    entries = market.entries_of(Collection(version=1, jobs=jobs))

    page = market.jobs_page(
        entries, city="pune", role="frontend-engineer", company=None, freshers=False, limit=10
    )
    assert page.total == 2
    assert [job.url[-1] for job in page.items] == ["2", "1"]

    freshers = market.jobs_page(
        entries, city=None, role=None, company="google", freshers=True, limit=10
    )
    assert [job.url[-1] for job in freshers.items] == ["1"]


def test_jobs_page_searches_title_and_company_and_pages_on() -> None:
    jobs = [
        _job(1, "Frontend Engineer", posted=date(2026, 12, 1), description="React and TypeScript"),
        _job(2, "Frontend Engineer", posted=date(2026, 12, 3)),
        _job(3, "Backend Engineer", posted=date(2026, 12, 4)),
    ]
    entries = market.entries_of(Collection(version=1, jobs=jobs))

    def page(**args: Any) -> MarketJobPage:
        return market.jobs_page(entries, city=None, role=None, company=None, freshers=False, **args)

    found = page(limit=10, search="FRONTEND google")
    assert [job.url[-1] for job in found.items] == ["2", "1"]
    assert found.items[1].skills == ["React", "TypeScript"]
    assert found.items[1].work_mode == "not_stated"
    assert page(limit=10, search="amazon").total == 0

    second = page(limit=2, offset=2)
    assert second.total == 3
    assert [job.url[-1] for job in second.items] == ["1"]


def test_a_collection_older_than_two_days_is_stale() -> None:
    now = datetime(2026, 12, 5, 9, tzinfo=UTC)
    assert not market.is_stale(now - timedelta(hours=30), now)
    assert market.is_stale(now - timedelta(days=3), now)
    assert market.is_stale(None, now)


def test_a_job_has_its_own_page_until_it_is_no_longer_collected() -> None:
    jobs = [
        _job(1, "Frontend Engineer Intern", description="React", min_years=0),
        _job(2, "Backend Engineer", posted=date(2026, 12, 3)),
    ]
    entries = market.entries_of(Collection(version=1, jobs=jobs))
    listed = market.jobs_page(entries, city=None, role=None, company=None, freshers=False, limit=5)
    intern = next(job for job in listed.items if job.title.endswith("Intern"))
    assert intern.slug == "frontend-engineer-intern-google"

    detail = market.job_detail(entries, intern.key, date(2026, 12, 8))
    assert detail is not None
    assert detail.description == "React"
    assert detail.skills == ["React"]
    assert detail.role_slug == "frontend-engineer"
    assert detail.city_slugs == ["pune"]
    assert detail.fresher
    assert detail.employment_type == "INTERN"
    # Dropped from collection KEEP_DAYS after it was first seen (no posted date).
    assert detail.valid_through == date(2026, 12, 8)

    # The key is stable from one collection to the next, and unknown keys find nothing.
    assert market.job_key("google:1") == intern.key
    assert market.job_detail(entries, "0" * 12, date(2026, 12, 8)) is None
    # Past that day it is gone, even before the daily clean-up deletes it.
    assert market.job_detail(entries, intern.key, date(2026, 12, 9)) is None


@pytest.mark.parametrize(
    ("title", "kind"),
    [
        ("SDE Intern", "INTERN"),
        ("Data Analyst (Contract)", "CONTRACTOR"),
        ("Part-time Tutor", "PART_TIME"),
        ("Software Engineer", None),
        ("Internal Tools Engineer", None),
    ],
)
def test_employment_type_comes_only_from_the_title(title: str, kind: str | None) -> None:
    assert market.employment_type_of(title) == kind


def test_only_listed_jobs_with_a_real_description_go_in_the_sitemap() -> None:
    long = "React " * 50
    jobs = [
        _job(1, "Frontend Engineer", description=long, posted=date(2026, 12, 2)),
        _job(2, "Backend Engineer", description=long, posted=date(2026, 12, 6)),
        _job(3, "Stub Engineer", description="React"),
        _job(4, "Old Engineer", description=long, posted=date(2026, 11, 20)),
    ]
    entries = market.entries_of(Collection(version=1, jobs=jobs))
    links = market.job_links(entries, date(2026, 12, 8))
    assert [link.slug for link in links] == [
        "backend-engineer-google",
        "frontend-engineer-google",
    ]
    assert links[0].posted_on == date(2026, 12, 6)


def test_a_jobs_skills_are_listed_once_in_the_order_it_names_them() -> None:
    assert market.skills_named(
        "TypeScript and React; React with TypeScript, account management"
    ) == [
        "TypeScript",
        "React",
    ]


async def test_the_market_is_built_before_anyone_asks(monkeypatch: pytest.MonkeyPatch) -> None:
    from backend.modules.career_jobs import service, store

    collection = Collection(version=987654, jobs=[])

    async def current(_db: object) -> Collection:
        return collection

    class Stop(Exception):
        pass

    async def stop(_seconds: float) -> None:
        raise Stop

    monkeypatch.setattr(store, "current", current)
    monkeypatch.setattr(asyncio, "sleep", stop)
    assert market.built_for(collection) is None
    with pytest.raises(Stop):
        await service.keep_market_warm()
    assert market.built_for(collection) is not None
