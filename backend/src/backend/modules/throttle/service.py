"""A safety net under every change anyone sends the API.

Costly actions (scoring, resume uploads, saving jobs) have their own limits in
their modules. This one sits under all of them, so an endpoint that was given
no limit of its own still can't be hammered by a script: each signed-in user,
and each address, can only send so many changes a minute.

Counts live in Postgres (one row per caller per minute), not in memory, so they
hold across every running copy of the API.
"""

import random
from datetime import UTC, datetime, timedelta

from fastapi import Request

from backend.core.client_ip import client_ip, hash_ip
from backend.core.exceptions import ForbiddenError, RateLimitedError
from backend.db.session import get_sessionmaker
from backend.modules.throttle import repository
from backend.modules.users.models import User

WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
# A person clicking around makes a few changes a minute; a busy session, a few
# dozen. Addresses get more room because a college or office shares one.
MAX_WRITES_PER_MINUTE_PER_USER = 120
MAX_WRITES_PER_MINUTE_PER_IP = 300
# Counts are kept this long, for the admin panel's unusual activity list.
KEEP_FOR = timedelta(days=7)
# Each counted write also clears out old rows this often, so no scheduled job is needed.
PRUNE_CHANCE = 0.005

SLOW_DOWN = "You're making changes faster than a person can. Please wait a minute and try again."


def _now() -> datetime:
    return datetime.now(UTC)


def window_start(now: datetime, per: timedelta) -> datetime:
    """The start of the fixed window (minute, hour, day) that `now` falls in."""
    seconds = per.total_seconds()
    return datetime.fromtimestamp(now.timestamp() // seconds * seconds, UTC)


async def count_write(
    scope: str,
    subject: str,
    limit: int,
    *,
    per: timedelta = timedelta(minutes=1),
    message: str = SLOW_DOWN,
) -> None:
    """Counts one change for the caller and refuses it once the window's limit is passed.

    Uses its own short transaction: a count held inside the request's
    transaction would lock the row until the request finished (seconds, for
    an AI call), queueing the caller's other changes behind it, and would be
    rolled back whenever the request failed.
    """
    now = _now()
    window = window_start(now, per)
    async with get_sessionmaker()() as session:
        count = await repository.increment(session, scope, subject, window)
        if random.random() < PRUNE_CHANCE:
            await repository.prune(session, now - KEEP_FOR)
        await session.commit()
    if count > limit:
        raise RateLimitedError(message)


# Routes that never ask who is calling. A change sent to them always counts against
# its address, whatever headers it carries.
PUBLIC_PREFIXES = ("/api/v1/public/", "/api/v1/extension/installs/", "/api/v1/internal/")


def _is_counted(request: Request) -> bool:
    # Payment webhooks come from the provider's few addresses, never from a user.
    return request.method in WRITE_METHODS and "/webhooks/" not in request.url.path


def _sends_sign_in(request: Request) -> bool:
    return request.headers.get("authorization", "").lower().startswith("bearer ")


async def limit_writes_by_ip(request: Request) -> None:
    """Router-wide dependency: changes from callers who are not signed in count
    against their address.

    A signed-in change counts against the account instead (`check_user`), so a
    whole college or office behind one address doesn't share one budget. Sending
    a made-up token to skip this gains nothing: every route outside
    PUBLIC_PREFIXES checks it and refuses the request before doing any work.
    """
    if not _is_counted(request):
        return
    if _sends_sign_in(request) and not request.url.path.startswith(PUBLIC_PREFIXES):
        return
    await count_write("ip", hash_ip(client_ip(request)), MAX_WRITES_PER_MINUTE_PER_IP)


async def check_user(request: Request, user: User) -> None:
    """Runs once the caller's account is known: a suspended account is turned
    away, and a change counts against the account's own limit.
    """
    if user.suspended_at is not None:
        raise ForbiddenError(
            "Your account is paused because of unusual activity. "
            "Reply to any Rolesetu email if you think this is a mistake."
        )
    if _is_counted(request):
        await count_write("user", str(user.id), MAX_WRITES_PER_MINUTE_PER_USER)
