"""Which database the app runs on, and the admin panel's switch between main and
backup (both on Neon's free plan: when one runs out of compute, the app moves).

Switching sets DATABASE_URL on Heroku; Heroku restarts the app on the new one.
Nothing here needs the current database, so it works while that one is down.
"""

import asyncio
from typing import Literal

import httpx
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from backend.core.config import get_settings
from backend.core.exceptions import BadRequestError, UnavailableError
from backend.db.session import connect_args

Target = Literal["main", "backup"]
CHECK_TIMEOUT_SECONDS = 10


class DatabaseCheck(BaseModel):
    name: Target
    configured: bool
    reachable: bool
    # Why it cannot be used, as the database said it ("exceeded the quota").
    problem: str | None = None


class DatabaseStatus(BaseModel):
    active: Target | None  # None: DATABASE_URL is neither of the two
    can_switch: bool
    databases: list[DatabaseCheck]


def _urls() -> dict[Target, str | None]:
    settings = get_settings()
    return {"main": settings.database_url_main, "backup": settings.database_url_backup}


def active() -> Target | None:
    current = get_settings().database_url
    return next((name for name, url in _urls().items() if url == current), None)


async def _check(name: Target, url: str | None) -> DatabaseCheck:
    if not url:
        return DatabaseCheck(name=name, configured=False, reachable=False)
    engine = create_async_engine(url, connect_args=connect_args(url), pool_size=1)
    try:
        async with asyncio.timeout(CHECK_TIMEOUT_SECONDS), engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
        return DatabaseCheck(name=name, configured=True, reachable=True)
    except Exception as error:  # any failure means "not usable": say why
        reason = str(getattr(error, "orig", None) or error) or type(error).__name__
        return DatabaseCheck(name=name, configured=True, reachable=False, problem=reason[:200])
    finally:
        await engine.dispose()


async def status() -> DatabaseStatus:
    settings = get_settings()
    checks = await asyncio.gather(*(_check(name, url) for name, url in _urls().items()))
    return DatabaseStatus(
        active=active(),
        can_switch=bool(settings.heroku_api_key and all(_urls().values())),
        databases=list(checks),
    )


async def switch(target: Target) -> None:
    """Points the app at `target`. The app restarts on it within about a minute."""
    settings = get_settings()
    url = _urls()[target]
    if not url or not settings.heroku_api_key:
        raise BadRequestError("The switch is not set up: see docs/runbooks/database-backup.md.")
    if active() == target:
        raise BadRequestError(f"The app already runs on the {target} database.")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(20.0)) as client:
            response = await client.patch(
                f"https://api.heroku.com/apps/{settings.heroku_app_name}/config-vars",
                json={"DATABASE_URL": url},
                headers={
                    "Accept": "application/vnd.heroku+json; version=3",
                    "Authorization": f"Bearer {settings.heroku_api_key}",
                },
            )
            response.raise_for_status()
    except httpx.HTTPError as error:
        raise UnavailableError("Heroku did not accept the change. Nothing was switched.") from error
