from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.client_ip import client_ip
from backend.db.session import get_db
from backend.modules.visits import service

router = APIRouter(prefix="/public", tags=["public"])


@router.post("/visits", status_code=204)
async def record_visit(
    request: Request,
    ip: str = Depends(client_ip),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """No sign-in: the website says it was opened today. Counted once per visitor per day."""
    await service.record_visit(
        db, client_ip=ip, user_agent=request.headers.get("user-agent", "")[:400]
    )
    return Response(status_code=204)
