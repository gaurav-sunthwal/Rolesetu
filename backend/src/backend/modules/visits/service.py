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

# Known crawlers by a word in their user agent, checked in order (the more specific
# names first): (slug, "ai" or "search"). Google-Extended and Applebot-Extended are
# robots.txt tokens, not user agents: those fetches arrive as Googlebot and Applebot.
CRAWLERS: list[tuple[str, str, str]] = [
    ("oai-searchbot", "oai_searchbot", "ai"),
    ("chatgpt-user", "chatgpt_user", "ai"),
    ("gptbot", "gptbot", "ai"),
    ("claude-searchbot", "claude_searchbot", "ai"),
    ("claude-user", "claude_user", "ai"),
    ("claudebot", "claudebot", "ai"),
    ("claude-web", "claudebot", "ai"),
    ("anthropic-ai", "claudebot", "ai"),
    ("perplexity-user", "perplexity_user", "ai"),
    ("perplexitybot", "perplexitybot", "ai"),
    ("mistralai-user", "mistral", "ai"),
    ("duckassistbot", "duckassistbot", "ai"),
    ("meta-externalagent", "meta_ai", "ai"),
    ("meta-externalfetcher", "meta_ai", "ai"),
    ("bytespider", "bytespider", "ai"),
    ("ccbot", "ccbot", "ai"),
    ("cohere-ai", "cohere", "ai"),
    ("youbot", "youbot", "ai"),
    ("amazonbot", "amazonbot", "ai"),
    ("applebot", "applebot", "search"),
    ("googlebot", "googlebot", "search"),
    ("bingbot", "bingbot", "search"),
    ("duckduckbot", "duckduckbot", "search"),
    ("yandexbot", "yandexbot", "search"),
]
CRAWLER_KIND = {slug: kind for _, slug, kind in CRAWLERS}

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


def is_bot(user_agent: str) -> bool:
    return not user_agent or bool(_BOT.search(user_agent))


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


_TABLET = re.compile(r"ipad|tablet|kindle|silk/", re.IGNORECASE)
_MOBILE = re.compile(r"mobi|iphone|ipod|android", re.IGNORECASE)


def device_of(user_agent: str) -> str:
    """mobile, tablet or desktop. Android tablets leave out "Mobile" from their agent."""
    if _TABLET.search(user_agent) or (
        "android" in user_agent.lower() and "mobile" not in user_agent.lower()
    ):
        return "tablet"
    return "mobile" if _MOBILE.search(user_agent) else "desktop"


async def record_visit(
    db: AsyncSession,
    *,
    client_ip: str,
    user_agent: str,
    referrer: str | None = None,
    utm_source: str | None = None,
    landing: str | None = None,
    tags: dict[str, str | None] | None = None,
    country: str | None = None,
    now: datetime | None = None,
) -> bool:
    """Counts the visit. False when it was not counted (a bot)."""
    if is_bot(user_agent):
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
        # A direct visit has nothing for campaign tags to describe.
        tags=tags if channel else None,
        device=device_of(user_agent),
        country=country,
    )
    if random.random() < PRUNE_CHANCE:
        await repository.prune(db, now - KEEP_FOR)
    return True


def crawler_of(user_agent: str) -> str | None:
    """The known crawler a user agent belongs to, or None for anything else."""
    agent = user_agent.lower()
    return next((slug for word, slug, _ in CRAWLERS if word in agent), None)


async def record_crawler_hit(
    db: AsyncSession, *, user_agent: str, path: str, now: datetime | None = None
) -> bool:
    """Counts a page fetch by a known crawler. False when the agent is not one."""
    bot = crawler_of(user_agent)
    if bot is None:
        return False
    now = now or datetime.now(UTC)
    await repository.add_crawler_hit(db, day=now.date(), bot=bot, path=path)
    if random.random() < PRUNE_CHANCE:
        await repository.prune_crawler_hits(db, (now - KEEP_FOR).date())
    return True
