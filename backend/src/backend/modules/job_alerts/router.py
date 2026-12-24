from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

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
