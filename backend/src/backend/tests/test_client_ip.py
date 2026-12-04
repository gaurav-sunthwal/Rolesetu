import pytest
from starlette.requests import Request

from backend.core.client_ip import PROXY_HEADER, UNPROXIED, client_ip
from backend.core.config import get_settings


def request(headers: dict[str, str]) -> Request:
    raw = [(key.encode(), value.encode("latin-1")) for key, value in headers.items()]
    return Request({"type": "http", "headers": raw, "client": ("10.0.0.1", 1234)})


@pytest.fixture
def secret(monkeypatch: pytest.MonkeyPatch) -> str:
    monkeypatch.setattr(get_settings(), "proxy_secret", "s3cret")
    return "s3cret"


def test_the_proxy_is_believed(secret: str) -> None:
    assert client_ip(request({PROXY_HEADER: secret, "x-real-ip": "1.2.3.4"})) == "1.2.3.4"


@pytest.mark.parametrize(
    "headers",
    [
        {"x-real-ip": "1.2.3.4"},
        {"x-forwarded-for": "1.2.3.4"},
        {PROXY_HEADER: "guess", "x-real-ip": "1.2.3.4"},
        {PROXY_HEADER: "s3crét", "x-real-ip": "1.2.3.4"},
    ],
)
def test_a_direct_caller_cannot_pick_its_address(secret: str, headers: dict[str, str]) -> None:
    """Every request not from the proxy shares one address, whatever it claims."""
    assert client_ip(request(headers)) == UNPROXIED


def test_without_a_secret_the_headers_are_believed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "proxy_secret", None)
    assert client_ip(request({"x-real-ip": "1.2.3.4"})) == "1.2.3.4"
    assert client_ip(request({})) == "10.0.0.1"
