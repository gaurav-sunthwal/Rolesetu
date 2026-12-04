"""Who may use the marketing server: a Firebase sign-in from the admin panel.

The same rule as the Rolesetu API's admin pages: a Google account whose
verified email is in ADMIN_EMAILS. The token is checked against Google's
published keys, so the server needs no Google credential of its own.
"""

import re
import time
from dataclasses import dataclass
from typing import Any

import httpx
from google.auth import exceptions as google_exceptions
from google.auth import jwt

from marketing.config import Settings

_KEYS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
)
_DEFAULT_KEEP_SECONDS = 3600


class NotAllowedError(Exception):
    """The request has no valid admin sign-in. The message is safe to show."""


@dataclass(frozen=True)
class Admin:
    email: str


class FirebaseAuth:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._keys: dict[str, str] = {}
        self._keys_expire_at = 0.0

    async def _public_keys(self) -> dict[str, str]:
        if self._keys and time.time() < self._keys_expire_at:
            return self._keys
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0)) as client:
            response = await client.get(_KEYS_URL)
        response.raise_for_status()
        max_age = re.search(r"max-age=(\d+)", response.headers.get("cache-control", ""))
        self._keys = response.json()
        self._keys_expire_at = time.time() + (
            int(max_age.group(1)) if max_age else _DEFAULT_KEEP_SECONDS
        )
        return self._keys

    async def admin(self, authorization: str | None) -> Admin:
        project_id = self._settings.firebase_project_id
        if not project_id:
            raise NotAllowedError("The server has no FIREBASE_PROJECT_ID set.")
        scheme, _, token = (authorization or "").partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise NotAllowedError("Sign in to the admin panel first.")
        try:
            keys = await self._public_keys()
            claims: dict[str, Any] = jwt.decode(token, certs=keys, audience=project_id)  # type: ignore[no-untyped-call]
        except (ValueError, google_exceptions.GoogleAuthError, httpx.HTTPError) as exc:
            raise NotAllowedError("Your sign-in has expired. Reload the page.") from exc
        if claims.get("iss") != f"https://securetoken.google.com/{project_id}":
            raise NotAllowedError("That sign-in is from a different project.")
        email = str(claims.get("email") or "").lower()
        allowed = {address.lower() for address in self._settings.admin_emails}
        if not email or claims.get("email_verified") is not True or email not in allowed:
            raise NotAllowedError("This account is not an admin.")
        return Admin(email=email)
