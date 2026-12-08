import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.email import send_email
from backend.modules.users import emails
from backend.modules.users.models import User
from backend.modules.users.schemas import SignupSource

logger = logging.getLogger(__name__)


async def get_or_create_user(
    db: AsyncSession, *, firebase_uid: str, email: str | None
) -> tuple[User, bool]:
    """Every authenticated request resolves to a row here. Returns the user and
    whether this request created it (their first sign-in).

    Almost always the user exists, so that is a single read. Only a first
    sign-in inserts, and it does so as an upsert because the dashboard fires
    several requests at once then; a plain insert would have two of them race
    and one fail on the unique constraint. Only the request whose insert
    landed gets a row back from RETURNING, so exactly one of them sees `True`.
    """
    by_uid = select(User).where(User.firebase_uid == firebase_uid)
    user = (await db.execute(by_uid)).scalar_one_or_none()
    if user is not None:
        return user, False

    inserted = await db.execute(
        insert(User)
        .values(firebase_uid=firebase_uid, email=email or f"{firebase_uid}@unknown.local")
        .on_conflict_do_nothing(index_elements=[User.firebase_uid])
        .returning(User.id)
    )
    created = inserted.scalar_one_or_none() is not None
    return (await db.execute(by_uid)).scalar_one(), created


async def count_users(db: AsyncSession) -> int:
    return (await db.execute(select(func.count()).select_from(User))).scalar_one()


async def send_signup_alert(*, user_id: uuid.UUID, email: str, total_users: int) -> None:
    """Tells the addresses in SIGNUP_ALERT_EMAILS that someone new signed up.
    Runs after the reply has gone out, so a slow or failing mail service never
    holds up or breaks the new user's first page load.
    """
    recipients = get_settings().signup_alert_emails
    message = emails.new_user_alert(
        email=email, signed_up_at=datetime.now(UTC), total_users=total_users
    )
    for recipient in recipients:
        try:
            await send_email(
                to=recipient,
                subject=message.subject,
                html=message.html,
                text=message.text,
                # Resend sends a given key once, so a first request that is
                # retried after a rollback cannot alert twice.
                idempotency_key=f"signup-alert-{user_id}-{recipient}",
            )
        except Exception:
            logger.exception("New sign-up alert was not sent")


# Only a new account takes a source: a later visit says nothing about how they found us.
SOURCE_WINDOW = timedelta(days=14)


def record_signup_via(user: User, via: str, now: datetime | None = None) -> None:
    """Keeps which feature a new account signed up through; the first one wins."""
    if (now or datetime.now(UTC)) - user.created_at > SOURCE_WINDOW or user.signup_via:
        return
    user.signup_via = via


def record_signup_source(user: User, source: SignupSource, now: datetime | None = None) -> None:
    """Keeps where a new account came from. The first link-or-referrer seen wins, and
    the answer to "Where did you hear about us?" is kept once; later calls change nothing."""
    if (now or datetime.now(UTC)) - user.created_at > SOURCE_WINDOW:
        return
    tracked = (
        user.signup_utm_source,
        user.signup_utm_medium,
        user.signup_utm_campaign,
        user.signup_referrer,
    )
    if not any(tracked):
        user.signup_utm_source = source.utm_source and source.utm_source.strip().lower()
        user.signup_utm_medium = source.utm_medium and source.utm_medium.strip().lower()
        user.signup_utm_campaign = source.utm_campaign and source.utm_campaign.strip().lower()
        user.signup_referrer = source.referrer
    if user.heard_about is None and source.heard_about is not None:
        user.heard_about = source.heard_about
        user.heard_about_detail = (source.heard_about_detail or "").strip() or None
