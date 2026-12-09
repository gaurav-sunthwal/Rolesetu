"""Who is calling, for the few routes that work without signing in."""

import hashlib
import hmac
import ipaddress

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


def network_of(ip: str) -> str:
    """The network an address belongs to, for limits a person shouldn't dodge by
    changing address. An IPv6 connection gets a whole /64 block and devices hop
    between its addresses (a new "temporary" one every few hours, one per browser
    profile), so the block is the visitor; an IPv4 address is kept as it is."""
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        return str(ipaddress.ip_network(f"{address}/64", strict=False))
    return ip


def hash_ip(ip: str) -> str:
    """What is stored in place of the address, which is never kept itself."""
    return hashlib.sha256(ip.encode()).hexdigest()
