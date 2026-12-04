"""What the admin panel sees and does about unusual activity."""

import uuid
from datetime import UTC, datetime, timedelta

from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.exceptions import NotFoundError
from backend.modules.throttle import repository
from backend.modules.users.models import User

LOOK_BACK = timedelta(days=7)
# A minute with this many changes is far past anyone using the site by hand.
FLAG_AT_WRITES_PER_MINUTE = 40
MAX_ROWS = 100


class UnusualActivityRow(BaseModel):
    user_id: uuid.UUID
    email: str
    busiest_minute: int
    writes_7d: int
    last_active: datetime | None
    suspended_at: datetime | None
    suspended_reason: str | None


class UnusualActivity(BaseModel):
    flag_at_writes_per_minute: int
    rows: list[UnusualActivityRow]


class SuspendWrite(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class SuspensionRead(BaseModel):
    user_id: uuid.UUID
    suspended_at: datetime | None
    suspended_reason: str | None


async def unusual_activity(db: AsyncSession) -> UnusualActivity:
    since = datetime.now(UTC) - LOOK_BACK
    rows = await repository.unusual_users(db, since, FLAG_AT_WRITES_PER_MINUTE, MAX_ROWS)
    return UnusualActivity(
        flag_at_writes_per_minute=FLAG_AT_WRITES_PER_MINUTE,
        rows=[
            UnusualActivityRow(
                user_id=user_id,
                email=email,
                busiest_minute=int(busiest),
                writes_7d=int(writes),
                last_active=last_active,
                suspended_at=suspended_at,
                suspended_reason=reason,
            )
            for user_id, email, busiest, writes, last_active, suspended_at, reason in rows
        ],
    )


async def _user(db: AsyncSession, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user


async def suspend(db: AsyncSession, *, user_id: uuid.UUID, reason: str) -> SuspensionRead:
    user = await _user(db, user_id)
    user.suspended_at = datetime.now(UTC)
    user.suspended_reason = reason.strip()
    return SuspensionRead(
        user_id=user.id, suspended_at=user.suspended_at, suspended_reason=user.suspended_reason
    )


async def unsuspend(db: AsyncSession, *, user_id: uuid.UUID) -> SuspensionRead:
    user = await _user(db, user_id)
    user.suspended_at = None
    user.suspended_reason = None
    return SuspensionRead(user_id=user.id, suspended_at=None, suspended_reason=None)
