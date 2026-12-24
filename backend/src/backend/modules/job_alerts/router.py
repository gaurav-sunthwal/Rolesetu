from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.db.session import get_db
from backend.modules.job_alerts import service

# No sign-in: the encrypted token in the email's link says who it is.
router = APIRouter(prefix="/public/job-alerts", tags=["job-alerts"])


class UnsubscribeWrite(BaseModel):
    token: Annotated[str, StringConstraints(min_length=20, max_length=500)]
    reason: service.Reason | None = None
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None


@router.post("/unsubscribe", status_code=204)
async def unsubscribe(payload: UnsubscribeWrite, db: AsyncSession = Depends(get_db)) -> None:
    """Stops the daily job alert for the person whose email held the link; with a
    reason, also records why."""
    await service.unsubscribe(db, payload.token, payload.reason, payload.note or None)


# The smallest transparent GIF: what the email's open pixel loads.
PIXEL = bytes.fromhex(
    "47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b"
)
Token = Annotated[str, Query(alias="t", max_length=2000)]


@router.get("/open", include_in_schema=False)
async def opened(t: Token, db: AsyncSession = Depends(get_db)) -> Response:
    """The open pixel. Many mail apps block images, so opens are a lower bound."""
    link = service.read_link(t)
    if link and link.kind == "open":
        await service.record_event(db, link)
    return Response(PIXEL, media_type="image/gif", headers={"Cache-Control": "no-store"})


@router.get("/go", include_in_schema=False)
async def go(t: Token, db: AsyncSession = Depends(get_db)) -> RedirectResponse:
    """Counts a click on one of the email's links, then opens it."""
    link = service.read_link(t)
    if link is None or link.kind == "open":
        return RedirectResponse(get_settings().dashboard_url, status_code=302)
    await service.record_event(db, link)
    return RedirectResponse(link.url, status_code=302)
