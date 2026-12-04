"""Counts website visitors without cookies and without keeping anyone's address.

The site sends one ping per browser per day. Here it becomes a keyed hash of
(day, address, browser), stored once per day: enough to count people, useless
for following anyone.
"""

import hashlib
import hmac
import random
import re
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.modules.visits import repository

# Search engines and link previews open pages too; they are not visitors.
_BOT = re.compile(r"bot|crawl|spider|slurp|preview|headless|lighthouse|monitor", re.IGNORECASE)
# The admin panel shows the last day; a few months is plenty to look back on.
KEEP_FOR = timedelta(days=90)
PRUNE_CHANCE = 0.01


def visitor_key(day: str, client_ip: str, user_agent: str) -> str:
    secret = (get_settings().encryption_key or "rolesetu-visits").encode()
    return hmac.new(secret, f"{day}|{client_ip}|{user_agent}".encode(), hashlib.sha256).hexdigest()


async def record_visit(
    db: AsyncSession, *, client_ip: str, user_agent: str, now: datetime | None = None
) -> bool:
    """Counts the visit. False when it was not counted (a bot)."""
    if not user_agent or _BOT.search(user_agent):
        return False
    now = now or datetime.now(UTC)
    await repository.add(
        db, visitor=visitor_key(now.date().isoformat(), client_ip, user_agent), day=now.date()
    )
    if random.random() < PRUNE_CHANCE:
        await repository.prune(db, now - KEEP_FOR)
    return True
