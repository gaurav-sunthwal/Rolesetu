from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.client_ip import client_ip, hash_ip
from backend.db.session import get_db
from backend.modules.admin.dependencies import Admin, get_admin
from backend.modules.feature_usage import service
from backend.modules.feature_usage.report import FeatureReport, feature_report
from backend.modules.feature_usage.service import ClientEvent
from backend.modules.throttle import service as throttle

router = APIRouter(prefix="/public", tags=["public"])
admin_router = APIRouter(prefix="/admin", tags=["admin"])

# Far above what one person clicks; only stops a script from filling the table.
EVENTS_PER_HOUR = 120


class ClientEventIn(BaseModel):
    event: ClientEvent


@router.post("/events", status_code=204)
async def record_event(payload: ClientEventIn, request: Request) -> None:
    """A click on the website worth counting (Share, Apply, sign in). Only the listed
    events are accepted, and only the visitor's hashed address is kept."""
    subject = hash_ip(client_ip(request))
    await throttle.count_write("events", subject, EVENTS_PER_HOUR, per=timedelta(hours=1))
    feature, action = payload.event.split(".")
    await service.record(feature, action, client_hash=subject)


@admin_router.get("/features", response_model=FeatureReport)
async def read_feature_report(
    days: Annotated[int, Query(ge=1, le=90)] = 30,
    _: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> FeatureReport:
    """The Features page: ATS checker and job page use, repeat use and the sign-ups
    each feature brought."""
    return await feature_report(db, days=days)
