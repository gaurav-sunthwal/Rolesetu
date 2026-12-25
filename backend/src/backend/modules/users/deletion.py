"""Deleting an account: the person's own "Delete my account" and the admin's.

Removes everything stored about the person: the user row takes every table
linked to it, and what lives elsewhere (resume files, ATS checker uploads, the
Gmail grant at Google, the waitlist entry, emailed extension links, the Firebase
sign-in) is removed here.
Payment records are the one exception: kept for tax, with the link to the person
emptied.
"""

import logging

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core import firebase_accounts, storage
from backend.core.exceptions import AppError
from backend.modules.ats_check.models import AtsUpload
from backend.modules.billing import subscriptions as billing_subscriptions
from backend.modules.inbox import service as inbox_service
from backend.modules.resumes.models import ResumeFile
from backend.modules.start_page.models import ExtensionLinkEmail
from backend.modules.users.models import User
from backend.modules.waitlist.models import WaitlistEntry

logger = logging.getLogger(__name__)


async def delete_account(db: AsyncSession, user: User) -> str:
    """Deletes the account's data and returns its Firebase uid. The caller commits,
    then calls `remove_sign_in`, so a failure there never leaves data behind.
    """
    # A deleted account must never be charged again. If Razorpay cannot be
    # reached this raises, and nothing is deleted.
    await billing_subscriptions.stop_all(db, user_id=user.id, reason="account_deleted")
    try:
        # Revokes the grant at Google too, not just our copy of it.
        await inbox_service.disconnect(db, user_id=user.id)
    except Exception:
        # The connection row still goes with the user; only Google's side is left.
        logger.exception("account delete: could not revoke Gmail user=%s", user.id)
    keys = list(
        await db.scalars(select(ResumeFile.storage_key).where(ResumeFile.user_id == user.id))
    )
    keys += await db.scalars(select(AtsUpload.storage_key).where(AtsUpload.user_id == user.id))
    for key in keys:
        try:
            await storage.delete_file(key)
        except AppError:
            # Deleting the account must not be blocked by one unreachable file.
            logger.exception("account delete: could not remove a resume file user=%s", user.id)
    await db.execute(
        delete(WaitlistEntry).where(func.lower(WaitlistEntry.email) == user.email.lower())
    )
    await db.execute(
        delete(ExtensionLinkEmail).where(ExtensionLinkEmail.email == user.email.lower())
    )
    firebase_uid = user.firebase_uid
    await db.delete(user)
    await db.flush()
    return firebase_uid


async def remove_sign_in(firebase_uid: str) -> str | None:
    """Deletes the Firebase sign-in. Returns why it could not, or None when it is gone."""
    try:
        await firebase_accounts.delete_sign_in(firebase_uid)
    except firebase_accounts.SignInNotRemovableError as exc:
        logger.warning("account delete: sign-in %s left behind: %s", firebase_uid, exc)
        return str(exc)
    return None
