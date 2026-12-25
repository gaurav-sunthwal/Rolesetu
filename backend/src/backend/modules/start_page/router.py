import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.client_ip import client_ip, hash_ip, network_of
from backend.core.config import get_settings
from backend.core.pagination import Page
from backend.db.session import get_db
from backend.modules.admin.dependencies import Admin, get_admin
from backend.modules.job_alerts.router import PIXEL
from backend.modules.start_page import service
from backend.modules.start_page.schemas import (
    EmailOutcome,
    LinkEmailIn,
    LinkEmailRow,
    StartPageEventIn,
    StartPageReport,
)
from backend.modules.throttle import service as throttle

router = APIRouter(prefix="/public/start-page", tags=["public"])
admin_router = APIRouter(prefix="/admin/start-page", tags=["admin"])


def _user_agent(request: Request) -> str:
    return request.headers.get("user-agent", "")[:400]


@router.post("/events", status_code=204)
async def record_event(
    payload: StartPageEventIn, request: Request, db: AsyncSession = Depends(get_db)
) -> None:
    """Something a visitor did on /start. Only listed actions, and no address is kept."""
    ip = client_ip(request)
    await throttle.count_write(
        "start", hash_ip(ip), service.EVENTS_PER_HOUR, per=timedelta(hours=1)
    )
    await service.record_event(db, payload, client_ip=ip, user_agent=_user_agent(request))


@router.post("/email-link", status_code=202)
async def email_link(
    payload: LinkEmailIn,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> None:
    """No sign-in: emails the extension's link to the address typed in and keeps the
    address. Asked again within two minutes, it is not sent twice."""
    record = await service.request_link(
        db,
        payload,
        client_hash=hash_ip(network_of(client_ip(request))),
        user_agent=_user_agent(request),
    )
    if record:
        background_tasks.add_task(service.send_link, record.id, record.email)


@router.get("/open/{email_id}", include_in_schema=False)
async def opened(email_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> Response:
    """The email's open pixel. Many mail apps block images, so opens are a lower bound."""
    await service.mark_seen(db, email_id, clicked=False)
    return Response(PIXEL, media_type="image/gif", headers={"Cache-Control": "no-store"})


@router.get("/go/{email_id}", include_in_schema=False)
async def go(email_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> RedirectResponse:
    """Counts a click on the emailed link, then opens the Chrome Web Store."""
    await service.mark_seen(db, email_id, clicked=True)
    return RedirectResponse(get_settings().extension_store_url, status_code=302)


@admin_router.get("", response_model=StartPageReport)
async def read_report(
    days: Annotated[int, Query(ge=1, le=90)] = 30,
    _: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> StartPageReport:
    """The Start page: visitors, everything they did, and what became of the emails."""
    return await service.report(db, days)


@admin_router.get("/emails", response_model=Page[LinkEmailRow])
async def list_emails(
    outcome: EmailOutcome | None = None,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    _: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> Page[LinkEmailRow]:
    """Everyone who asked for the extension link by email, newest first."""
    return await service.list_emails(db, outcome=outcome, cursor=cursor, limit=limit)
