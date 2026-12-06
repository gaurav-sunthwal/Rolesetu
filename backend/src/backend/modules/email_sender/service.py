"""Lets an admin switch the Gmail account Rolesetu's email comes from.

Google sends the browser back to the Connect Gmail redirect the Google client
already lists (inbox/router.py forwards it here by its `state`), so no new
redirect URI is needed in Cloud Console. The admin page then posts the code
back from its signed-in session, which is what proves which admin asked.
"""

import base64
import json
import time
from email.utils import parseaddr
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core import email
from backend.core.config import get_settings
from backend.core.encryption import decrypt_text, encrypt_text
from backend.core.exceptions import UnavailableError, ValidationFailedError
from backend.modules.admin.dependencies import Admin
from backend.modules.email_sender import repository
from backend.modules.email_sender.schemas import SenderStatus

SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
# openid + email give the account's address with the token, without read access to mail.
SCOPES = f"openid email {SEND_SCOPE}"
STATE_PREFIX = "email-sender"
STATE_VALID_SECONDS = 600
_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"


def _client() -> tuple[str, str]:
    settings = get_settings()
    if not settings.google_client_id or not settings.google_client_secret:
        raise UnavailableError(
            "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set on the server."
        )
    return settings.google_client_id, settings.google_client_secret


async def status(db: AsyncSession) -> SenderStatus:
    sender = await repository.get(db)
    if sender is not None:
        return SenderStatus(
            source="admin",
            address=sender.address,
            connected_by=sender.connected_by,
            connected_at=sender.updated_at,
            last_error=sender.last_error,
        )
    settings = get_settings()
    on_server = bool(settings.resend_api_key) or bool(
        settings.gmail_sender_refresh_token and settings.google_client_id
    )
    if not on_server:
        return SenderStatus(source="none", address=None)
    return SenderStatus(source="server", address=parseaddr(settings.email_from)[1] or None)


def connect_url(admin: Admin) -> str:
    client_id, _ = _client()
    state = encrypt_text(f"{STATE_PREFIX}|{admin.email}|{int(time.time())}")
    return f"{_AUTH_URL}?" + urlencode(
        {
            "client_id": client_id,
            "redirect_uri": get_settings().google_redirect_uri,
            "response_type": "code",
            "scope": SCOPES,
            # A refresh token every time: Google only gives one on the first
            # sign-in unless asked to show the consent screen again.
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )


def _read_state(state: str) -> tuple[str, int] | None:
    """(admin email, issued at) when `state` was made by connect_url, else None."""
    try:
        prefix, admin_email, issued = decrypt_text(state).split("|", 2)
        return (admin_email, int(issued)) if prefix == STATE_PREFIX else None
    except Exception:
        return None


def is_sender_state(state: str) -> bool:
    return _read_state(state) is not None


def _email_in(id_token: str) -> str | None:
    """The address in Google's id_token. Not verified: it came straight from
    Google's token endpoint over TLS, in answer to our own client secret."""
    try:
        payload = id_token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError):
        return None
    address = claims.get("email")
    return str(address) if address and claims.get("email_verified") else None


async def _exchange_code(code: str) -> dict[str, Any]:
    client_id, client_secret = _client()
    async with httpx.AsyncClient(timeout=get_settings().email_timeout_seconds) as client:
        response = await client.post(
            email.GOOGLE_TOKEN_URL,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "grant_type": "authorization_code",
                "redirect_uri": get_settings().google_redirect_uri,
            },
        )
    if response.status_code >= 400:
        raise ValidationFailedError("Google did not accept the sign-in. Press Connect Gmail again.")
    body: dict[str, Any] = response.json()
    return body


async def finish_connecting(
    db: AsyncSession, *, admin: Admin, code: str, state: str
) -> SenderStatus:
    read = _read_state(state)
    if (
        read is None
        or read[0].lower() != admin.email
        or time.time() - read[1] > STATE_VALID_SECONDS
    ):
        raise ValidationFailedError(
            "This sign-in link has expired or was started by another admin. "
            "Press Connect Gmail again."
        )
    body = await _exchange_code(code)
    address = _email_in(str(body.get("id_token", "")))
    if SEND_SCOPE not in str(body.get("scope", "")) or "refresh_token" not in body:
        raise ValidationFailedError(
            "Permission to send email was not given. Press Connect Gmail and tick "
            "“Send email on your behalf”."
        )
    if address is None:
        raise ValidationFailedError("Google did not say which address this is. Try again.")
    await repository.replace(
        db,
        address=address,
        encrypted_token=encrypt_text(str(body["refresh_token"])),
        connected_by=admin.email,
    )
    return await status(db)


async def disconnect(db: AsyncSession) -> SenderStatus:
    """Back to the server's own setting (GMAIL_SENDER_REFRESH_TOKEN), if any."""
    await repository.remove(db)
    return await status(db)


async def send_test(admin: Admin) -> str:
    if not await email.is_configured():
        raise ValidationFailedError("No sender is set up. Connect a Gmail account first.")
    try:
        await email.send_email(
            to=admin.email,
            subject="Rolesetu test email",
            html=None,
            text="This is a test from the admin panel. If you can read it, email is working.",
            idempotency_key=f"sender-test-{admin.email}-{int(time.time())}",
        )
    except httpx.HTTPError as exc:
        raise UnavailableError(
            "The test email was not sent. Google refused the account; press Connect Gmail "
            "and sign in again."
        ) from exc
    return admin.email
