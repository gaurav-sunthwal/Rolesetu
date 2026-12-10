from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Form, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.client_ip import client_ip, hash_ip, network_of
from backend.db.session import get_db
from backend.modules.ats_check import leads, service
from backend.modules.ats_check.schemas import AtsCheck, AtsReportEmail, AtsReportSent
from backend.modules.billing.service import is_pro
from backend.modules.users.dependencies import get_db_user
from backend.modules.users.models import User

router = APIRouter(prefix="/public", tags=["public"])
user_router = APIRouter(prefix="/ats-check", tags=["ats-check"])


@router.post("/ats-check", response_model=AtsCheck)
async def ats_check(
    request: Request,
    resume_text: Annotated[str | None, Form(max_length=service.MAX_TEXT_CHARS)] = None,
    file: UploadFile | None = None,
) -> AtsCheck:
    """No sign-in: scores how well a resume (PDF or pasted text) reads in an ATS,
    with code alone. A copy is kept in R2 for admins; no model is called. 5 checks a day
    per address, then 402 (sign up for more). If bots start using it, verify a
    Cloudflare Turnstile token here, before any work.
    """
    # One byte over the limit is enough to know it is too big.
    pdf = await file.read(service.MAX_PDF_BYTES + 1) if file else None
    # The network, not the address: an IPv6 visitor has many addresses to hop between.
    who = service.Checker(client_hash=hash_ip(network_of(client_ip(request))))
    return await service.check(who, pdf=pdf, resume_text=resume_text)


@router.post("/ats-check/email-report", response_model=AtsReportSent)
async def email_report(
    payload: AtsReportEmail,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> AtsReportSent:
    """No sign-in: emails the score to the address typed in and keeps that address,
    with whether its owner asked for tips. 3 a day per visitor."""
    name = payload.name.strip() if payload.name and payload.name.strip() else None
    address = await leads.save(
        db,
        email=str(payload.email),
        name=name,
        score=payload.score,
        tips=payload.tips,
        client_hash=hash_ip(network_of(client_ip(request))),
    )
    background_tasks.add_task(leads.send_report, address, name, payload.score)
    return AtsReportSent()


@user_router.post("", response_model=AtsCheck)
async def ats_check_signed_in(
    request: Request,
    resume_text: Annotated[str | None, Form(max_length=service.MAX_TEXT_CHARS)] = None,
    file: UploadFile | None = None,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> AtsCheck:
    """The same check for a signed-in user: 5 a day on Free (then 402, go Pro), 50 on Pro."""
    pdf = await file.read(service.MAX_PDF_BYTES + 1) if file else None
    who = service.Checker(
        client_hash=hash_ip(network_of(client_ip(request))),
        user_id=user.id,
        pro=await is_pro(db, user_id=user.id),
    )
    return await service.check(who, pdf=pdf, resume_text=resume_text)
