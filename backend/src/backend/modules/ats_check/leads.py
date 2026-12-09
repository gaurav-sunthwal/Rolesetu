"""Who the ATS checker can reach: the name and email on each checked resume (the
page tells people), and 'Email me my report' for signed-out visitors.

The report email is plain text with one link, like the founder's notes: it reads
as a note, and mail filters treat it that way.
"""

import hashlib
import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.email import send_email
from backend.core.exceptions import RateLimitedError
from backend.db.session import get_sessionmaker
from backend.modules.admin.emails import SENDER_NAME
from backend.modules.ats_check.models import AtsLead

logger = logging.getLogger(__name__)

# Reports one visitor can send in a day: a few addresses, not a mailing run.
MAX_PER_DAY = 3
CHECKER_PATH = "/tools/ats-resume-checker"


async def save(
    db: AsyncSession, *, email: str, name: str | None, score: int, tips: bool, client_hash: str
) -> str:
    """Keeps the address (a repeat updates its row) and returns it, lower-cased."""
    since = datetime.now(UTC) - timedelta(days=1)
    recent = await db.scalar(
        select(func.count())
        .select_from(AtsLead)
        .where(
            AtsLead.client_hash == client_hash,
            AtsLead.source == "report_email",
            AtsLead.updated_at > since,
        )
    )
    if (recent or 0) >= MAX_PER_DAY:
        raise RateLimitedError("Too many reports sent from here today. Try again tomorrow.")
    address = email.strip().lower()
    values = {
        "email": address,
        "name": name,
        "score": score,
        "wants_tips": tips,
        "source": "report_email",
    }
    await db.execute(
        insert(AtsLead)
        .values(**values, client_hash=client_hash)
        .on_conflict_do_update(
            index_elements=[AtsLead.email],
            set_={**values, "client_hash": client_hash, "updated_at": func.now()},
        )
    )
    await db.commit()
    return address


async def remember_from_resume(
    *, email: str, name: str | None, score: int, client_hash: str
) -> None:
    """Keeps the contact details on a checked resume, in its own transaction after
    the reply. A known address gets the new score (and a name if it had none); a
    choice its owner made about tips is never changed."""
    try:
        async with get_sessionmaker()() as session:
            await session.execute(
                insert(AtsLead)
                .values(
                    email=email,
                    name=name,
                    score=score,
                    wants_tips=False,
                    source="resume",
                    client_hash=client_hash,
                )
                .on_conflict_do_update(
                    index_elements=[AtsLead.email],
                    set_={
                        "score": score,
                        "name": func.coalesce(AtsLead.name, name),
                        "updated_at": func.now(),
                    },
                )
            )
            await session.commit()
    except Exception:
        # The address is left out of the log on purpose.
        logger.exception("ATS contact was not saved")


def report_text(*, name: str | None, score: int, site: str) -> tuple[str, str]:
    """Subject and body of the report email."""
    hello = f"Hi {name.split()[0]}," if name else "Hi,"
    body = f"""\
{hello}

Your resume scored {score}/100 in the Rolesetu ATS check.

To see each fix, and fix them all in one click, open the checker again:
{site}{CHECKER_PATH}

With a free account you also get a match score for every job you open and a resume \
tailored to each one.

You're getting this because this address was entered on Rolesetu. Not you, or don't \
want more? Reply "stop" and you won't hear from us again.

Rolesetu
"""
    return f"Your ATS score: {score}/100", body


async def send_report(address: str, name: str | None, score: int) -> None:
    """Runs after the reply: a slow or failing mail service never breaks the request."""
    subject, text = report_text(name=name, score=score, site=get_settings().dashboard_url)
    day = datetime.now(UTC).date().isoformat()
    digest = hashlib.sha256(address.encode()).hexdigest()
    try:
        await send_email(
            to=address,
            subject=subject,
            html=None,
            text=text,
            idempotency_key=f"ats-report-{digest}-{day}-{score}",
            sender_name=SENDER_NAME,
        )
    except Exception:
        # The address is left out of the log on purpose.
        logger.exception("ATS report email was not sent")
