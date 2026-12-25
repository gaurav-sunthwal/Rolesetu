"""Counts what visitors do on the ad landing page, and emails them the extension link.

Anyone can type any address into that form, so sending is limited three ways: per
visitor's network, per address, and in total (Gmail allows about 500 emails a day,
shared with every other Rolesetu email).
"""

import hashlib
import logging
import random
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.email import is_configured as email_is_configured
from backend.core.email import send_email
from backend.core.pagination import Page, decode_cursor, encode_cursor
from backend.db.session import get_sessionmaker
from backend.modules.start_page import emails, repository
from backend.modules.start_page.models import ExtensionLinkEmail, StartPageEvent
from backend.modules.start_page.schemas import (
    EmailOutcome,
    LinkEmailCounts,
    LinkEmailIn,
    LinkEmailRow,
    StartActionCount,
    StartDeviceCount,
    StartPageDay,
    StartPageEventIn,
    StartPageReport,
    StartSourceCount,
)
from backend.modules.throttle import service as throttle
from backend.modules.visits import service as visits

logger = logging.getLogger(__name__)

DAY = timedelta(days=1)
# Indian mobile networks put many phones behind one address, so this is generous.
PER_NETWORK = 20
PER_ADDRESS = 3
PER_DAY_IN_TOTAL = 200
EVENTS_PER_HOUR = 1000
# The same address asked for again this soon is a double press, not a second request.
REPEAT = timedelta(minutes=2)
TRY_TOMORROW = "Too many links sent today. Share or copy the link instead."
LINKS = "/api/v1/public/start-page"


async def record_event(
    db: AsyncSession, event: StartPageEventIn, *, client_ip: str, user_agent: str
) -> None:
    if visits.is_bot(user_agent):
        return
    now = datetime.now(UTC)
    db.add(
        StartPageEvent(
            visitor=visits.visitor_key(now.date().isoformat(), client_ip, user_agent),
            action=event.action,
            detail=event.detail,
            source=event.source,
            device=visits.device_of(user_agent),
        )
    )
    if random.random() < visits.PRUNE_CHANCE:
        await repository.prune_events(db, now - visits.KEEP_FOR)
    await db.commit()


async def request_link(
    db: AsyncSession, payload: LinkEmailIn, *, client_hash: str, user_agent: str
) -> ExtensionLinkEmail | None:
    """Saves the request and returns it, to be sent. None for a repeat just sent."""
    address = str(payload.email).strip().lower()
    if await repository.recently_requested(db, address, datetime.now(UTC) - REPEAT):
        return None
    subject = hashlib.sha256(address.encode()).hexdigest()
    for scope, who, limit in (
        ("link_ip", client_hash, PER_NETWORK),
        ("link_to", subject, PER_ADDRESS),
        ("link_all", "all", PER_DAY_IN_TOTAL),
    ):
        await throttle.count_write(scope, who, limit, per=DAY, message=TRY_TOMORROW)
    record = ExtensionLinkEmail(
        id=uuid.uuid4(),
        email=address,
        source=payload.source,
        device=visits.device_of(user_agent),
        status="sending",
    )
    db.add(record)
    await db.commit()
    return record


async def send_link(email_id: uuid.UUID, address: str) -> None:
    """Runs after the reply: a slow or failing mail service never holds up the page."""
    site = get_settings().dashboard_url.rstrip("/")
    # The random id is the whole secret: it only counts an open or a click.
    message = emails.extension_link(
        site=site, link=f"{site}{LINKS}/go/{email_id}", pixel=f"{site}{LINKS}/open/{email_id}"
    )
    status = "failed"
    try:
        # send_email does nothing when no provider is set up; that is not "sent".
        if await email_is_configured():
            await send_email(
                to=address,
                subject=message.subject,
                html=message.html,
                text=message.text,
                idempotency_key=f"extension-link-{email_id}",
                sender_name=emails.SENDER_NAME,
            )
            status = "sent"
        else:
            logger.error("extension link email=%s not sent: no email provider", email_id)
    except Exception:
        # The address is left out of the log on purpose.
        logger.exception("extension link email=%s was not sent", email_id)
    async with get_sessionmaker()() as db:
        await repository.set_status(db, email_id, status)
        await db.commit()


async def mark_seen(db: AsyncSession, email_id: uuid.UUID, *, clicked: bool) -> None:
    await repository.mark_seen(db, email_id, clicked=clicked)
    await db.commit()


async def report(db: AsyncSession, days: int) -> StartPageReport:
    since = datetime.now(UTC) - timedelta(days=days)
    event, email = StartPageEvent, ExtensionLinkEmail
    visitors = await repository.visitors_by(db, since, event.source)
    asked = await repository.emails_by(db, since, email.source)
    devices = await repository.visitors_by(db, since, event.device)
    by_day: dict[date, StartPageDay] = {}
    for name, counts in (
        ("visitors", await repository.visitors_by(db, since, repository.ist_day(event.created_at))),
        ("emails", await repository.emails_by(db, since, repository.ist_day(email.created_at))),
    ):
        for day, count in counts.items():
            setattr(by_day.setdefault(day, StartPageDay(day=day)), name, count)
    added, people, sent, failed, opened, clicked = await repository.email_counts(db, since)
    return StartPageReport(
        visitors=await repository.visitors(db, since),
        emails=LinkEmailCounts(
            added=added, people=people, sent=sent, failed=failed, opened=opened, clicked=clicked
        ),
        actions=[
            StartActionCount(action=action, detail=detail, times=times, people=who)
            for action, detail, times, who in await repository.actions(db, since)
        ],
        sources=sorted(
            (
                StartSourceCount(
                    source=source, visitors=visitors.get(source, 0), emails=asked.get(source, 0)
                )
                for source in visitors.keys() | asked.keys()
            ),
            key=lambda row: (row.visitors, row.emails),
            reverse=True,
        ),
        devices=[
            StartDeviceCount(device=device, visitors=count) for device, count in devices.items()
        ],
        days=sorted(by_day.values(), key=lambda row: row.day),
    )


async def list_emails(
    db: AsyncSession, *, outcome: EmailOutcome | None, cursor: str | None, limit: int
) -> Page[LinkEmailRow]:
    rows = await repository.list_emails(
        db, outcome=outcome, after=decode_cursor(cursor) if cursor else None, limit=limit + 1
    )
    more = len(rows) > limit
    rows = rows[:limit]
    return Page(
        items=[LinkEmailRow.model_validate(row, from_attributes=True) for row in rows],
        next_cursor=encode_cursor(rows[-1].created_at, rows[-1].id) if more else None,
    )
