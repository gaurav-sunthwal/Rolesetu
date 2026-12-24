"""Sends the daily job alert to Rolesetu's most active users: their best fresh jobs,
each with its match score. Runs on a timer inside the API (see `run_forever`).

The jobs are scored in GitHub Actions after the daily collection (`prescore`, which
includes these people via `recipients`); this only reads the saved rankings.

Each email is written to outreach_emails before it is sent, as with the feedback
email: a server that stops halfway may miss one, but never sends a person two in a day.
"""

import asyncio
import json
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta, timezone
from typing import Literal
from urllib.parse import quote

from cryptography.fernet import InvalidToken
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.email import is_configured as email_is_configured
from backend.core.email import send_email
from backend.core.encryption import decrypt_text, encrypt_text
from backend.core.exceptions import ValidationFailedError
from backend.db.session import get_sessionmaker
from backend.modules.admin.leaderboard import leaderboard
from backend.modules.admin.models import OutreachEmail
from backend.modules.career_jobs.service import best_jobs
from backend.modules.feedback.repository import SENT_BY
from backend.modules.job_alerts import emails
from backend.modules.job_alerts.models import JobAlertEvent, JobAlertOptOut

logger = logging.getLogger(__name__)

JOB_ALERT = "daily_job_alert"
IST = timezone(timedelta(hours=5, minutes=30))
# Mornings, after the collection (04:47 IST) and the scoring that follows it. A
# server that was down at SEND_AT still sends until SEND_UNTIL; later, the day is skipped.
SEND_AT = time(8, 30)
SEND_UNTIL = time(10, 0)
JOBS_PER_EMAIL = 5
# "Most active" is counted over this period.
ACTIVE_DAYS = 30
_LOCK_KEY = 0x10B_A1E7
# Picked on the unsubscribe page (dashboard/src/app/unsubscribe/jobs).
Reason = Literal["too_many", "not_relevant", "low_scores", "found_job", "other"]


@dataclass(frozen=True)
class Recipient:
    user_id: uuid.UUID
    email: str
    name: str | None


async def recipients(db: AsyncSession) -> list[Recipient]:
    """The people who use the app on the most days, with a resume (a match score needs
    one), leaving out anyone who unsubscribed."""
    count = get_settings().job_alert_users
    if count <= 0:
        return []
    board = await leaderboard(db, days=ACTIVE_DAYS, limit=50)
    opted_out = set((await db.execute(select(JobAlertOptOut.user_id))).scalars())
    daily = sorted(board.users, key=lambda row: (row.active_days, row.total_actions), reverse=True)
    return [
        Recipient(user_id=row.user_id, email=row.email, name=row.name)
        for row in daily
        if row.has_resume and row.user_id not in opted_out
    ][:count]


def unsubscribe_url(site: str, user_id: uuid.UUID) -> str:
    """A link only this person's email holds: their id, encrypted."""
    return f"{site}/unsubscribe/jobs?t={quote(encrypt_text(str(user_id)), safe='')}"


async def unsubscribe(
    db: AsyncSession, token: str, reason: Reason | None, note: str | None
) -> None:
    """Stops the alert for the person the link was made for. Sent again with a reason,
    it records why; a reason already given is kept when a later call has none."""
    try:
        user_id = uuid.UUID(decrypt_text(token))
    except (InvalidToken, ValueError) as error:
        raise ValidationFailedError("This unsubscribe link is not valid.") from error
    values = {"reason": reason, "note": note}
    statement = insert(JobAlertOptOut).values(user_id=user_id, **values)
    try:
        await db.execute(
            statement.on_conflict_do_update(
                index_elements=[JobAlertOptOut.user_id],
                set_={
                    key: func.coalesce(statement.excluded[key], getattr(JobAlertOptOut, key))
                    for key in values
                }
                | {"updated_at": func.now()},
            )
        )
    except IntegrityError:
        await db.rollback()  # The account was deleted since: nothing left to stop.
        return
    await db.commit()


EventKind = Literal["open", "apply", "match", "all"]
_LINKS = "/api/v1/public/job-alerts"


def _token(email_id: uuid.UUID, kind: str, job_key: str, url: str) -> str:
    return quote(encrypt_text(json.dumps([str(email_id), kind, job_key, url])), safe="")


def pixel_url(site: str, email_id: uuid.UUID) -> str:
    return f"{site}{_LINKS}/open?t={_token(email_id, 'open', '', '')}"


def tracker(site: str, email_id: uuid.UUID) -> emails.Track:
    """Sends each link of one email through /go, which counts the click and redirects.
    The target is inside the encrypted token, so the link can't be pointed elsewhere."""

    def track(kind: str, url: str, job_key: str) -> str:
        return f"{site}{_LINKS}/go?t={_token(email_id, kind, job_key, url)}"

    return track


@dataclass(frozen=True)
class Link:
    email_id: uuid.UUID
    kind: EventKind
    job_key: str
    url: str


def read_link(token: str) -> Link | None:
    """The link a token was made for, or None when it wasn't made by us."""
    try:
        email_id, kind, job_key, url = json.loads(decrypt_text(token))
        link = Link(uuid.UUID(email_id), kind, job_key, url)
    except (InvalidToken, ValueError, TypeError):
        return None
    if kind not in ("open", "apply", "match", "all") or (
        kind != "open" and not url.startswith(("https://", "http://"))
    ):
        return None
    return link


async def record_event(db: AsyncSession, link: Link) -> None:
    """Counts an open or click once per email, kind and job; repeats change nothing."""
    statement = insert(JobAlertEvent).values(
        id=uuid.uuid4(), email_id=link.email_id, kind=link.kind, job_key=link.job_key[:100]
    )
    try:
        await db.execute(statement.on_conflict_do_nothing())
        await db.commit()
    except IntegrityError:
        await db.rollback()  # The email's record is gone (account deleted).


def _today_start(now: datetime) -> datetime:
    return datetime.combine(now.astimezone(IST).date(), time(0), IST)


def seconds_until_next_send(now: datetime) -> float:
    today = datetime.combine(now.astimezone(IST).date(), SEND_AT, IST)
    upcoming = today if now < today else today + timedelta(days=1)
    return (upcoming - now).total_seconds()


async def send_due(now: datetime | None = None) -> int:
    """Sends today's alerts not sent yet, between SEND_AT and SEND_UNTIL. Returns how many."""
    now = now or datetime.now(UTC)
    if not SEND_AT <= now.astimezone(IST).time() < SEND_UNTIL:
        return 0
    if not await email_is_configured():
        return 0
    site = get_settings().dashboard_url.rstrip("/")
    sessionmaker = get_sessionmaker()
    async with sessionmaker() as db:
        if not bool((await db.execute(select(func.pg_try_advisory_xact_lock(_LOCK_KEY)))).scalar()):
            return 0  # Another server instance is doing this round.
        already = set(
            (
                await db.execute(
                    select(OutreachEmail.user_id).where(
                        OutreachEmail.kind == JOB_ALERT,
                        OutreachEmail.created_at >= _today_start(now),
                    )
                )
            ).scalars()
        )
        due: list[tuple[Recipient, emails.Alert, OutreachEmail]] = []
        for person in await recipients(db):
            if person.user_id in already:
                continue
            jobs, total = await best_jobs(db, person.user_id, JOBS_PER_EMAIL)
            if not jobs:
                continue  # Not scored yet: nothing worth sending today.
            email_id = uuid.uuid4()
            alert = emails.daily_jobs(
                full_name=person.name,
                jobs=jobs,
                total=total,
                site=site,
                unsubscribe=unsubscribe_url(site, person.user_id),
                track=tracker(site, email_id),
                pixel=pixel_url(site, email_id),
            )
            record = OutreachEmail(
                id=email_id,
                user_id=person.user_id,
                admin_email=SENT_BY,
                kind=JOB_ALERT,
                subject=alert.subject[:200],
                status="sending",
            )
            db.add(record)
            due.append((person, alert, record))
        await db.commit()

    sent = 0
    for person, alert, record in due:
        try:
            await send_email(
                to=person.email,
                subject=alert.subject,
                html=alert.html,
                text=alert.text,
                idempotency_key=f"job-alert-{record.id}",
                sender_name=emails.SENDER_NAME,
            )
            record.status = "sent"
            sent += 1
        except Exception as exc:
            logger.warning("job alert to user=%s failed: %s", person.user_id, type(exc).__name__)
            record.status = "failed"
            record.error = "The email service refused or did not answer."
        async with sessionmaker() as db:
            await db.merge(record)
            await db.commit()
    return sent


async def run_forever() -> None:
    """Checks once at start (a restart in the morning window still sends today's), then
    daily at 08:30 IST.
    One database wake a day: Neon's free plan bills the time it is awake."""
    while True:
        try:
            sent = await send_due()
            if sent:
                logger.info("job alerts sent: %d", sent)
        except Exception:
            logger.exception("job alert round failed")
        await asyncio.sleep(seconds_until_next_send(datetime.now(UTC)) + 60)
