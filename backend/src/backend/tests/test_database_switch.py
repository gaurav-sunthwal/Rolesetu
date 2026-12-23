"""The admin panel's database switch. No database and no network: Heroku's API is
replaced, and only the settings the switch reads are changed."""

from typing import Any

import httpx
import pytest

from backend.core.config import get_settings
from backend.core.exceptions import BadRequestError
from backend.modules.admin import database_switch

MAIN = "postgresql+asyncpg://u:p@main-pooler.neon.tech/db?ssl=require"
BACKUP = "postgresql+asyncpg://u:p@backup-pooler.neon.tech/db?ssl=require"


@pytest.fixture
def heroku(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    settings = get_settings()
    monkeypatch.setattr(settings, "database_url_main", MAIN)
    monkeypatch.setattr(settings, "database_url_backup", BACKUP)
    monkeypatch.setattr(settings, "heroku_api_key", "token")
    monkeypatch.setattr(settings, "database_url", MAIN)
    sent: list[dict[str, Any]] = []

    class Client:
        def __init__(self, **_: object) -> None: ...
        async def __aenter__(self) -> "Client":
            return self

        async def __aexit__(self, *_: object) -> None: ...
        async def patch(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> Any:
            sent.append({"url": url, "json": json, "auth": headers["Authorization"]})
            return type("Answer", (), {"raise_for_status": lambda self: None})()

    monkeypatch.setattr(httpx, "AsyncClient", Client)
    return sent


def test_knows_which_database_is_active(heroku: list[dict[str, Any]]) -> None:
    assert database_switch.active() == "main"


async def test_switch_sets_database_url_on_heroku(heroku: list[dict[str, Any]]) -> None:
    await database_switch.switch("backup")
    assert heroku == [
        {
            "url": "https://api.heroku.com/apps/rolesetu/config-vars",
            "json": {"DATABASE_URL": BACKUP},
            "auth": "Bearer token",
        }
    ]


async def test_switch_to_the_active_database_is_refused(heroku: list[dict[str, Any]]) -> None:
    with pytest.raises(BadRequestError):
        await database_switch.switch("main")
    assert heroku == []


async def test_switch_without_setup_is_refused(
    heroku: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "heroku_api_key", None)
    with pytest.raises(BadRequestError):
        await database_switch.switch("backup")
    assert heroku == []
