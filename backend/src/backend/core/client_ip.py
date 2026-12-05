"""Who is calling, for the few routes that work without signing in."""

import hashlib
import hmac

from fastapi import Request

from backend.core.config import get_settings

# Set by the dashboard's /api proxy (dashboard/src/proxy.ts) to PROXY_SECRET.
PROXY_HEADER = "x-rolesetu-proxy"
# Every request that did not come through the proxy shares this one address. Real
# visitors always come through it; only scripts calling the API host directly do
# not, and they must not be able to pick a fresh address for each request.
UNPROXIED = "unproxied"


def came_through_proxy(request: Request) -> bool:
    """True when the request carries the proxy's secret (always, without PROXY_SECRET set)."""
    secret = get_settings().proxy_secret
    # Compared as bytes: compare_digest raises on non-ASCII text, which a caller could send.
    sent = request.headers.get(PROXY_HEADER, "").encode()
    return not secret or hmac.compare_digest(sent, secret.encode())


def client_ip(request: Request) -> str:
    """The visitor's address, used only to rate limit them.

    The proxy puts the visitor's address in X-Real-IP. Anyone can send that
    header, so it is believed only when the request also carries the proxy's
    secret. Without PROXY_SECRET set (local development), it is believed as sent.
    """
    if not came_through_proxy(request):
        return UNPROXIED
    real = request.headers.get("x-real-ip")
    if real:
        return real.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def hash_ip(ip: str) -> str:
    """What is stored in place of the address, which is never kept itself."""
    return hashlib.sha256(ip.encode()).hexdigest()
