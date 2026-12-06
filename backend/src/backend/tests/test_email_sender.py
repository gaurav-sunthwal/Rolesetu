"""Switching the Gmail account Rolesetu sends from, in the admin panel."""

import base64
import json
from collections.abc import AsyncGenerator
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from httpx import AsyncClient
from sqlalchemy import delete

from backend.core import email
from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.modules.email_sender import service
from backend.modules.email_sender.models import EmailSender
from backend.tests.conftest import ClientFactory

API = "/api/v1"


def _id_token(address: str) -> str:
    claims = json.dumps({"email": address, "email_verified": True}).encode()
    return f"x.{base64.urlsafe_b64encode(claims).decode().rstrip('=')}.y"


@pytest.fixture
async def admin(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient]:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    settings = get_settings()
    monkeypatch.setattr(settings, "admin_emails", [f"{client.headers['x-test-uid']}@example.com"])
    monkeypatch.setattr(settings, "google_client_id", "client")
    monkeypatch.setattr(settings, "google_client_secret", "secret")
    monkeypatch.setattr(settings, "gmail_sender_refresh_token", "server-token")
    monkeypatch.setattr(settings, "resend_api_key", None)
    monkeypatch.setattr(settings, "email_from", "Rolesetu <old@gmail.com>")
    yield client
    async with get_sessionmaker()() as db:
        await db.execute(delete(EmailSender))
        await db.commit()


async def _connect(admin: AsyncClient, monkeypatch: pytest.MonkeyPatch, address: str) -> Any:
    async def exchange(code: str) -> dict[str, Any]:
        assert code == "the-code"
        return {
            "refresh_token": "admin-token",
            "scope": f"openid email {service.SEND_SCOPE}",
            "id_token": _id_token(address),
        }

    monkeypatch.setattr(service, "_exchange_code", exchange)
    url = (await admin.get(f"{API}/admin/email-sender/connect-url")).json()["url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    # Google comes back to the Connect Gmail redirect, which hands over to admin.
    back = await admin.get(
        f"{API}/inbox/gmail/callback", params={"code": "the-code", "state": state}
    )
    assert back.status_code == 307
    assert back.headers["location"].startswith(f"{get_settings().admin_url.rstrip('/')}/email?")
    return await admin.post(
        f"{API}/admin/email-sender/connect", json={"code": "the-code", "state": state}
    )


async def test_email_sender_is_admin_only(client: AsyncClient) -> None:
    assert (await client.get(f"{API}/admin/email-sender")).status_code == 403
    assert (await client.get(f"{API}/admin/email-sender/connect-url")).status_code == 403
    connect = await client.post(
        f"{API}/admin/email-sender/connect", json={"code": "c", "state": "s"}
    )
    assert connect.status_code == 403
    assert (await client.delete(f"{API}/admin/email-sender")).status_code == 403
    assert (await client.post(f"{API}/admin/email-sender/test")).status_code == 403


async def test_a_connected_account_sends_until_it_is_disconnected(
    admin: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    before = (await admin.get(f"{API}/admin/email-sender")).json()
    assert (before["source"], before["address"]) == ("server", "old@gmail.com")

    connected = await _connect(admin, monkeypatch, "new@gmail.com")
    assert connected.status_code == 200
    assert (connected.json()["source"], connected.json()["address"]) == ("admin", "new@gmail.com")

    sent: list[tuple[str, str]] = []

    async def fake_send(_: object, __: object, gmail: Any, *, sender: str, **___: object) -> None:
        sent.append((gmail.refresh_token, sender))

    monkeypatch.setattr(email, "_send_with_gmail", fake_send)
    await email.send_email(
        to="a@example.com", subject="s", html=None, text="t", idempotency_key="k"
    )
    assert sent[-1] == ("admin-token", "Rolesetu <new@gmail.com>")

    after = (await admin.delete(f"{API}/admin/email-sender")).json()
    assert after["source"] == "server"
    await email.send_email(
        to="a@example.com", subject="s", html=None, text="t", idempotency_key="k"
    )
    assert sent[-1] == ("server-token", "Rolesetu <old@gmail.com>")


async def test_a_connect_link_from_another_admin_is_refused(
    admin: AsyncClient, make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    url = (await admin.get(f"{API}/admin/email-sender/connect-url")).json()["url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    other = make_client()
    other.headers["x-test-verified"] = "1"
    monkeypatch.setattr(
        get_settings(),
        "admin_emails",
        [*get_settings().admin_emails, f"{other.headers['x-test-uid']}@example.com"],
    )
    refused = await other.post(
        f"{API}/admin/email-sender/connect", json={"code": "c", "state": state}
    )
    assert refused.status_code == 422


async def test_the_users_own_gmail_callback_is_unchanged(client: AsyncClient) -> None:
    back = await client.get(f"{API}/inbox/gmail/callback", params={"code": "c", "state": "junk"})
    assert "/app/settings?" in back.headers["location"]
