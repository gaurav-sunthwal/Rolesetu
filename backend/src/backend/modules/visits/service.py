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

# Checked in order: gemini.google.com is an assistant, google.* a search engine.
_AI = {
    "chatgpt.com": "chatgpt",
    "chat.openai.com": "chatgpt",
    "openai.com": "chatgpt",
    "perplexity.ai": "perplexity",
    "claude.ai": "claude",
    "gemini.google.com": "gemini",
    "copilot.microsoft.com": "copilot",
    "chat.deepseek.com": "deepseek",
    "deepseek.com": "deepseek",
    "grok.com": "grok",
    "meta.ai": "meta_ai",
    "you.com": "you",
    "phind.com": "phind",
}
_SEARCH = re.compile(
    r"(^|\.)(?P<name>google|bing|duckduckgo|yahoo|yandex|ecosia|baidu|brave|startpage)\."
)
PRUNE_CHANCE = 0.01


def visitor_key(day: str, client_ip: str, user_agent: str) -> str:
    secret = (get_settings().encryption_key or "rolesetu-visits").encode()
    return hmac.new(secret, f"{day}|{client_ip}|{user_agent}".encode(), hashlib.sha256).hexdigest()


def classify(referrer: str | None, utm_source: str | None) -> tuple[str | None, str | None]:
    """(channel, source) for a visit: an AI assistant, a search engine, another site,
    or (None, None) for a direct visit. Assistants often send no referrer but tag the
    link (ChatGPT adds utm_source=chatgpt.com), so the tag is checked first."""
    for value in (utm_source, referrer):
        host = (value or "").strip().lower().removeprefix("www.")
        if not host:
            continue
        for domain, name in _AI.items():
            if host in (domain, name) or host.endswith(f".{domain}"):
                return "ai", name
        if found := _SEARCH.search(f".{host}."):
            return "search", found.group("name")
    other = referrer or utm_source
    if other:
        return "referral", other.strip().lower().removeprefix("www.")
    return None, None


async def record_visit(
    db: AsyncSession,
    *,
    client_ip: str,
    user_agent: str,
    referrer: str | None = None,
    utm_source: str | None = None,
    landing: str | None = None,
    now: datetime | None = None,
) -> bool:
    """Counts the visit. False when it was not counted (a bot)."""
    if not user_agent or _BOT.search(user_agent):
        return False
    now = now or datetime.now(UTC)
    channel, source = classify(referrer, utm_source)
    await repository.add(
        db,
        visitor=visitor_key(now.date().isoformat(), client_ip, user_agent),
        day=now.date(),
        channel=channel,
        source=source,
        landing=landing,
    )
    if random.random() < PRUNE_CHANCE:
        await repository.prune(db, now - KEEP_FOR)
    return True
