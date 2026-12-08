"""Counts feature use. A failure to count never fails the feature itself."""

import logging
import uuid
from typing import Literal

from backend.db.session import get_sessionmaker
from backend.modules.feature_usage.models import FeatureEvent

logger = logging.getLogger(__name__)

# Clicks the website reports itself (POST /public/events); everything else is
# recorded by the API where it happens, so it can't be faked from outside.
ClientEvent = Literal[
    "job_page.signin_click", "job_page.apply", "job_page.share", "ats.signup_click"
]


async def record(
    feature: str,
    action: str,
    *,
    user_id: uuid.UUID | None = None,
    client_hash: str | None = None,
    detail: str | None = None,
    score: int | None = None,
) -> None:
    """Saves one use in its own short transaction, so a request's rollback can't undo it."""
    try:
        async with get_sessionmaker()() as session:
            session.add(
                FeatureEvent(
                    feature=feature,
                    action=action,
                    user_id=user_id,
                    client_hash=client_hash,
                    detail=detail,
                    score=score,
                )
            )
            await session.commit()
    except Exception:
        logger.exception("feature event not saved feature=%s action=%s", feature, action)
