from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db.session import get_db
from backend.modules.admin.dependencies import Admin, get_admin
from backend.modules.email_sender import service
from backend.modules.email_sender.schemas import ConnectUrl, SenderConnect, SenderStatus, TestSent

router = APIRouter(prefix="/admin/email-sender", tags=["email-sender"])


@router.get("", response_model=SenderStatus)
async def read_sender(
    _: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SenderStatus:
    return await service.status(db)


@router.get("/connect-url", response_model=ConnectUrl)
async def read_connect_url(admin: Admin = Depends(get_admin)) -> ConnectUrl:
    return ConnectUrl(url=service.connect_url(admin))


@router.post("/connect", response_model=SenderStatus)
async def connect(
    payload: SenderConnect, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SenderStatus:
    return await service.finish_connecting(db, admin=admin, code=payload.code, state=payload.state)


@router.delete("", response_model=SenderStatus)
async def disconnect(
    _: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SenderStatus:
    return await service.disconnect(db)


@router.post("/test", response_model=TestSent)
async def send_test(admin: Admin = Depends(get_admin)) -> TestSent:
    return TestSent(to=await service.send_test(admin))
