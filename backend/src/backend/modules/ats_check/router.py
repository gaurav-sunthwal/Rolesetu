from typing import Annotated

from fastapi import APIRouter, Form, Request, UploadFile

from backend.core.client_ip import client_ip
from backend.modules.ats_check import service
from backend.modules.ats_check.schemas import AtsCheck

router = APIRouter(prefix="/public", tags=["public"])


@router.post("/ats-check", response_model=AtsCheck)
async def ats_check(
    request: Request,
    resume_text: Annotated[str | None, Form(max_length=service.MAX_TEXT_CHARS)] = None,
    file: UploadFile | None = None,
) -> AtsCheck:
    """No sign-in: scores how well a resume (PDF or pasted text) reads in an ATS,
    with code alone. Nothing is stored and no model is called, so a per-address
    limit is the only guard. If bots start using it, verify a Cloudflare Turnstile
    token here, before any work.
    """
    # One byte over the limit is enough to know it is too big.
    pdf = await file.read(service.MAX_PDF_BYTES + 1) if file else None
    return await service.check(ip=client_ip(request), pdf=pdf, resume_text=resume_text)
