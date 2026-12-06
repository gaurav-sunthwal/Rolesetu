import logging
import uuid
from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.exceptions import UnavailableError, ValidationFailedError
from backend.core.pagination import Page
from backend.db.session import get_db
from backend.modules.email_sender import service as email_sender
from backend.modules.inbox import gmail, service
from backend.modules.inbox.schemas import (
    ConnectUrl,
    EmailRead,
    GmailConnect,
    InboxInsights,
    InboxStatus,
    InterviewRead,
    InterviewUpdate,
    ReviewAction,
)
from backend.modules.users.dependencies import get_db_user
from backend.modules.users.models import User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/inbox", tags=["inbox"])


@router.get("/status", response_model=InboxStatus)
async def read_inbox_status(
    user: User = Depends(get_db_user), db: AsyncSession = Depends(get_db)
) -> InboxStatus:
    return await service.get_status(db, user_id=user.id)


@router.get("/gmail/connect-url", response_model=ConnectUrl)
async def read_gmail_connect_url(user: User = Depends(get_db_user)) -> ConnectUrl:
    """Where to send the browser so the user can grant read-only access."""
    return ConnectUrl(url=service.connect_url(user.id))


@router.get("/gmail/callback", include_in_schema=False)
async def gmail_callback(
    code: str | None = None, state: str | None = None, error: str | None = None
) -> RedirectResponse:
    """Google sends the browser here after the consent screen, with no login
    header. Nothing is connected here: the code goes back to Settings, whose
    signed-in session finishes the job (see `connect_gmail`). That is what stops
    a consent link started by someone else from connecting to their account.
    """
    if state and email_sender.is_sender_state(state):
        # An admin connecting the account Rolesetu sends email from: finished
        # by the admin page's signed-in session (see modules/email_sender).
        admin_back = f"{get_settings().admin_url.rstrip('/')}/email?"
        if error or not code:
            return RedirectResponse(f"{admin_back}{urlencode({'gmail': 'denied'})}")
        return RedirectResponse(f"{admin_back}{urlencode({'code': code, 'state': state})}")
    back = f"{get_settings().dashboard_url}/app/settings?"
    if error or not code or not state:
        return RedirectResponse(f"{back}{urlencode({'gmail': 'denied'})}")
    return RedirectResponse(f"{back}{urlencode({'gmail': 'finish', 'code': code, 'state': state})}")


@router.post("/gmail/connect", response_model=InboxStatus)
async def connect_gmail(
    payload: GmailConnect,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> InboxStatus:
    """Finishes connecting with what Google's redirect brought back, for the
    signed-in user only, then starts reading their recent job mail."""
    try:
        await service.finish_connecting(db, user_id=user.id, code=payload.code, state=payload.state)
    except service.InvalidConnectStateError as exc:
        raise ValidationFailedError(
            "This Gmail link has expired or was started from another account. "
            "Press Connect Gmail and try again."
        ) from exc
    except gmail.GmailApiOffError as exc:
        logger.warning("Connecting Gmail failed: the Gmail API is not enabled for this project")
        raise UnavailableError(
            "Google accepted the sign-in, but the Gmail API is switched off for this app's "
            "Google Cloud project. Enable “Gmail API” there, then connect again."
        ) from exc
    except gmail.GmailAccessLostError as exc:
        # Google's own explanation, kept in the server log (it holds no token).
        logger.warning("Connecting Gmail failed: %s", exc)
        raise ValidationFailedError(
            "Gmail was not connected. Read access is needed to continue."
        ) from exc

    await service.start_sync(db, user_id=user.id)
    await db.commit()  # the background reader must see the new connection
    background_tasks.add_task(service.run_sync, user.id)
    return await service.get_status(db, user_id=user.id)


@router.delete("/gmail", status_code=204)
async def disconnect_gmail(
    user: User = Depends(get_db_user), db: AsyncSession = Depends(get_db)
) -> None:
    await service.disconnect(db, user_id=user.id)


@router.post("/sync", response_model=InboxStatus, status_code=202)
async def sync_inbox(
    background_tasks: BackgroundTasks,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> InboxStatus:
    """Starts reading the inbox and returns at once. Poll `/inbox/status` until
    `sync_status` is back to "idle".
    """
    await service.start_sync(db, user_id=user.id)
    await db.commit()  # the background reader must see "syncing" when it starts
    background_tasks.add_task(service.run_sync, user.id)
    return await service.get_status(db, user_id=user.id)


@router.get("/messages", response_model=Page[EmailRead])
async def list_inbox_messages(
    state: Literal["linked", "created", "review", "dismissed"] | None = None,
    # Only the mails about one application, for showing them beside it.
    application_id: uuid.UUID | None = None,
    cursor: str | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> Page[EmailRead]:
    return await service.list_messages(
        db,
        user_id=user.id,
        state=state,
        application_id=application_id,
        cursor=cursor,
        limit=limit,
    )


@router.patch("/messages/{message_id}", response_model=EmailRead)
async def resolve_inbox_message(
    message_id: uuid.UUID,
    payload: ReviewAction,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> EmailRead:
    return await service.resolve(db, user_id=user.id, message_id=message_id, payload=payload)


@router.get("/insights", response_model=InboxInsights)
async def read_inbox_insights(
    user: User = Depends(get_db_user), db: AsyncSession = Depends(get_db)
) -> InboxInsights:
    """Patterns across the user's applications: what the jobs that said no
    asked for that their profile did not show.
    """
    return await service.get_insights(db, user_id=user.id)


@router.get("/interviews", response_model=list[InterviewRead])
async def list_interviews(
    user: User = Depends(get_db_user), db: AsyncSession = Depends(get_db)
) -> list[InterviewRead]:
    """Interviews found in the user's mail, soonest first. Not paginated: a
    person has a handful of these, and the list is capped at 200.
    """
    return await service.list_interviews(db, user_id=user.id)


@router.patch("/interviews/{interview_id}", response_model=InterviewRead)
async def update_interview(
    interview_id: uuid.UUID,
    payload: InterviewUpdate,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> InterviewRead:
    """Sets or corrects the time, link or place. A time the user has set is
    never overwritten by a later mail.
    """
    return await service.update_interview(
        db, user_id=user.id, interview_id=interview_id, payload=payload
    )


@router.delete("/interviews/{interview_id}", status_code=204)
async def delete_interview(
    interview_id: uuid.UUID,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await service.delete_interview(db, user_id=user.id, interview_id=interview_id)
