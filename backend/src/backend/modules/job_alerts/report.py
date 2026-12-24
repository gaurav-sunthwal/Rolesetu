"""The admin panel's view of the daily job alert: what was sent, opened and clicked,
and who unsubscribed and why."""

import uuid
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.admin.models import OutreachEmail
from backend.modules.job_alerts.models import JobAlertEvent, JobAlertOptOut
from backend.modules.job_alerts.service import IST, JOB_ALERT
from backend.modules.users.models import User

DAYS = 30


class AlertCounts(BaseModel):
    sent: int = 0
    # Opened: the pixel loaded or any link was clicked (many apps block the pixel).
    opened: int = 0
    # Emails with at least one link clicked.
    clicked: int = 0
    apply_clicks: int = 0
    match_clicks: int = 0
    all_jobs_clicks: int = 0


class AlertDay(AlertCounts):
    day: date


class AlertPerson(AlertCounts):
    user_id: uuid.UUID
    email: str
    name: str | None
    last_sent: datetime
    unsubscribed: bool


class OptOutRow(BaseModel):
    user_id: uuid.UUID
    email: str
    name: str | None
    reason: str | None
    note: str | None
    at: datetime


class JobAlertReport(BaseModel):
    days_covered: int
    totals: AlertCounts
    days: list[AlertDay]
    people: list[AlertPerson]
    opt_outs: list[OptOutRow]


def _add(counts: AlertCounts, clicks: dict[str, int]) -> None:
    counts.sent += 1
    counts.opened += bool(clicks)
    counts.clicked += bool(clicks.keys() - {"open"})
    counts.apply_clicks += clicks.get("apply", 0)
    counts.match_clicks += clicks.get("match", 0)
    counts.all_jobs_clicks += clicks.get("all", 0)


async def report(db: AsyncSession, now: datetime | None = None) -> JobAlertReport:
    since = (now or datetime.now(UTC)) - timedelta(days=DAYS)
    sent = (
        await db.execute(
            select(OutreachEmail.id, OutreachEmail.created_at, User.id, User.email, User.name)
            .join(User, User.id == OutreachEmail.user_id)
            .where(
                OutreachEmail.kind == JOB_ALERT,
                OutreachEmail.status == "sent",
                OutreachEmail.created_at >= since,
            )
            .order_by(OutreachEmail.created_at)
        )
    ).all()
    events = (
        await db.execute(
            select(JobAlertEvent.email_id, JobAlertEvent.kind, func.count())
            .where(JobAlertEvent.email_id.in_([row[0] for row in sent]))
            .group_by(JobAlertEvent.email_id, JobAlertEvent.kind)
        )
    ).all()
    clicks: dict[uuid.UUID, dict[str, int]] = defaultdict(dict)
    for email_id, kind, count in events:
        clicks[email_id][kind] = count
    opt_outs = (
        await db.execute(
            select(JobAlertOptOut, User.email, User.name)
            .join(User, User.id == JobAlertOptOut.user_id)
            .order_by(JobAlertOptOut.updated_at.desc())
        )
    ).all()
    stopped = {opt_out.user_id for opt_out, _, _ in opt_outs}

    totals = AlertCounts()
    days: dict[date, AlertDay] = {}
    people: dict[uuid.UUID, AlertPerson] = {}
    for email_id, created_at, user_id, email, name in sent:
        day = created_at.astimezone(IST).date()
        person = people.setdefault(
            user_id,
            AlertPerson(
                user_id=user_id,
                email=email,
                name=name,
                last_sent=created_at,
                unsubscribed=user_id in stopped,
            ),
        )
        person.last_sent = created_at
        for counts in (totals, days.setdefault(day, AlertDay(day=day)), person):
            _add(counts, clicks.get(email_id, {}))
    return JobAlertReport(
        days_covered=DAYS,
        totals=totals,
        days=sorted(days.values(), key=lambda row: row.day, reverse=True),
        people=sorted(people.values(), key=lambda row: (row.clicked, row.opened), reverse=True),
        opt_outs=[
            OptOutRow(
                user_id=opt_out.user_id,
                email=email,
                name=name,
                reason=opt_out.reason,
                note=opt_out.note,
                at=opt_out.updated_at,
            )
            for opt_out, email, name in opt_outs
        ],
    )
