from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.exceptions import ValidationFailedError
from backend.core.security import CurrentUser, require_dashboard_session
from backend.db.session import get_db
from backend.modules.users import deletion
from backend.modules.users.dependencies import resolve_user
from backend.modules.users.schemas import UserRead

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserRead)
async def read_current_user(
    background_tasks: BackgroundTasks,
    current_user: CurrentUser = Depends(require_dashboard_session),
    db: AsyncSession = Depends(get_db),
) -> UserRead:
    user = await resolve_user(db, current_user, background_tasks)
    return UserRead.model_validate(user)


@router.delete("/me", status_code=204)
async def delete_my_account(
    confirm_email: Annotated[str, Query(max_length=320)],
    background_tasks: BackgroundTasks,
    current_user: CurrentUser = Depends(require_dashboard_session),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Deletes the caller's account and everything stored for it, for good.
    Dashboard sign-in only (never the extension's key), and the caller repeats
    their email address. A suspended account can still do this: it is their data.
    """
    user = await resolve_user(db, current_user, background_tasks)
    if confirm_email.strip().lower() != user.email.lower():
        raise ValidationFailedError("Type your email address exactly to confirm.")
    firebase_uid = await deletion.delete_account(db, user)
    # The data is deleted for good before the sign-in is touched.
    await db.commit()
    await deletion.remove_sign_in(firebase_uid)
