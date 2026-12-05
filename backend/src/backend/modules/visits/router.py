from fastapi import APIRouter, Body, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.client_ip import came_through_proxy, client_ip
from backend.core.exceptions import ForbiddenError
from backend.db.session import get_db
from backend.modules.visits import service

router = APIRouter(prefix="/public", tags=["public"])

TAG = r"^[\w.\-+ ]+$"
# Set by the site's proxy from Vercel's own country header (dashboard/src/proxy.ts).
COUNTRY_HEADER = "x-visitor-country"


class VisitIn(BaseModel):
    """Where the visit came from. Hosts and a path only: never a full address."""

    referrer: str | None = Field(
        default=None, max_length=255, pattern=r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$"
    )
    utm_source: str | None = Field(default=None, max_length=100, pattern=TAG)
    utm_medium: str | None = Field(default=None, max_length=100, pattern=TAG)
    utm_campaign: str | None = Field(default=None, max_length=100, pattern=TAG)
    utm_content: str | None = Field(default=None, max_length=100, pattern=TAG)
    landing: str | None = Field(default=None, max_length=200, pattern=r"^/[\w\-./]*$")


@router.post("/visits", status_code=204)
async def record_visit(
    request: Request,
    # Optional: pages cached from before this field existed send no body.
    payload: VisitIn | None = Body(default=None),
    ip: str = Depends(client_ip),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """No sign-in: the website says it was opened today. Counted once per visitor per day."""
    visit = payload or VisitIn()
    await service.record_visit(
        db,
        client_ip=ip,
        user_agent=request.headers.get("user-agent", "")[:400],
        referrer=visit.referrer,
        utm_source=visit.utm_source,
        landing=visit.landing,
        tags={
            "utm_medium": _lower(visit.utm_medium),
            "utm_campaign": _lower(visit.utm_campaign),
            "utm_content": _lower(visit.utm_content),
        },
        country=_country(request),
    )
    return Response(status_code=204)


def _lower(tag: str | None) -> str | None:
    return tag.strip().lower() if tag else None


def _country(request: Request) -> str | None:
    """Believed only from the proxy: anyone calling the API directly could send any."""
    code = request.headers.get(COUNTRY_HEADER, "").strip().upper()
    return (
        code
        if came_through_proxy(request) and len(code) == 2 and code.isascii() and code.isalpha()
        else None
    )


class CrawlerHitIn(BaseModel):
    user_agent: str = Field(max_length=400)
    path: str = Field(max_length=200, pattern=r"^/[\w\-./]*$")


@router.post("/crawler-hits", status_code=204)
async def record_crawler_hit(
    payload: CrawlerHitIn, request: Request, db: AsyncSession = Depends(get_db)
) -> Response:
    """Sent by the site's own proxy when a known crawler fetches a public page.
    Only accepted with the proxy's secret, so nobody else can inflate the counts."""
    if not came_through_proxy(request):
        raise ForbiddenError("Only the site's proxy reports crawler hits.")
    await service.record_crawler_hit(db, user_agent=payload.user_agent, path=payload.path)
    return Response(status_code=204)
