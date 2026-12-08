"""Monthly trend posts: averages over daily snapshots, and change since last month. No database."""

from datetime import date

from backend.modules.career_jobs import trends
from backend.modules.career_jobs.schemas import DaySnapshot, SkillCount, SnapshotCount


def _day(total: int, python: int, data_engineers: int, pune_freshers: int = 0) -> DaySnapshot:
    return DaySnapshot(
        total_jobs=total,
        skills=[SkillCount(name="Python", jobs=python), SkillCount(name="SQL", jobs=total // 4)],
        roles=[
            SnapshotCount(
                slug="data-engineer", name="Data Engineer", jobs=data_engineers, fresher_jobs=0
            )
        ],
        cities=[
            SnapshotCount(slug="pune", name="Pune", jobs=total // 2, fresher_jobs=pune_freshers)
        ],
    )


def test_a_month_is_averaged_over_its_days() -> None:
    days = [_day(1000, 300, 100, pune_freshers=40)] * 10 + [_day(2000, 400, 100)] * 10
    report = trends.report("2026-12", days, None)
    assert report.days == 20
    assert report.jobs == 1500
    assert report.previous_month is None
    python = next(skill for skill in report.skills if skill.name == "Python")
    # (0.3 + 0.2) / 2: each day's share, averaged.
    assert python.share == 0.25
    assert python.change is None
    [pune] = report.cities
    assert (pune.jobs, pune.fresher_jobs) == (750, 20)


def test_growth_is_compared_with_the_month_before() -> None:
    before = [_day(1000, 200, 100)] * 25
    now = [_day(1000, 300, 150)] * 22
    report = trends.report("2027-01", now, before)
    assert report.previous_month == "2026-12"
    assert report.previous_jobs == 1000
    python = next(skill for skill in report.skills if skill.name == "Python")
    assert python.change == 0.1
    [role] = report.roles
    assert (role.jobs, role.previous_jobs, role.growth) == (150, 100, 0.5)


def test_a_thin_month_before_is_not_compared_and_small_groups_get_no_growth() -> None:
    report = trends.report("2027-01", [_day(1000, 300, 150)] * 22, [_day(1000, 200, 100)] * 5)
    assert report.previous_month is None
    small = trends.report("2027-01", [_day(100, 30, 10)] * 22, [_day(100, 20, 5)] * 22)
    assert small.roles[0].growth is None


def test_months_roll_over_the_year() -> None:
    assert trends.previous_month("2027-01") == "2026-12"
    assert trends.month_of(date(2026, 3, 9)) == "2026-03"
