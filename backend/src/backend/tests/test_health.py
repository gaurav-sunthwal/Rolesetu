import pytest
from httpx import ASGITransport, AsyncClient

from backend.core.config import get_settings
from backend.main import app


async def test_health() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


async def test_health_reports_the_deployed_commit_on_both_paths(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The deploy workflow reads the commit through the website's /api proxy."""
    monkeypatch.setattr(get_settings(), "render_git_commit", "abc1234")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        for path in ("/health", "/api/v1/health"):
            body = (await client.get(path)).json()
            assert body["commit"] == "abc1234", path
