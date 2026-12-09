"""People who used the ATS checker and can be reached: signed-in users (their account's
name and email), the name and email on each checked resume, and visitors who asked for
their report by email."""

from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.modules.ats_check.models import AtsLead
from backend.modules.billing.models import BillingOrder
from backend.modules.feature_usage.models import FeatureEvent
from backend.modules.users.models import User

# shortcut: one unpaged list, newest first; page it once it passes a few thousand people.
MAX_CONTACTS = 2000


class AtsContact(BaseModel):
    kind: Literal["account", "resume", "report_email"]
    name: str | None
    email: str
    pro: bool = False
    checks: int
    last_score: int | None
    last_at: datetime
    # True for accounts; for everyone else, only if they ticked "send me tips".
    wants_tips: bool


async def ats_contacts(db: AsyncSession) -> list[AtsContact]:
    now = datetime.now(UTC)
    checked = FeatureEvent.feature == "ats", FeatureEvent.action == "check"
    last_score = (
        select(FeatureEvent.score)
        .where(*checked, FeatureEvent.user_id == User.id)
        .order_by(FeatureEvent.created_at.desc())
        .limit(1)
        .correlate(User)
        .scalar_subquery()
    )
    pro = exists(
        select(BillingOrder.id).where(
            BillingOrder.user_id == User.id,
            BillingOrder.status == "paid",
            BillingOrder.pro_starts_at <= now,
            BillingOrder.pro_ends_at > now,
        )
    )
    last_at = func.max(FeatureEvent.created_at)
    accounts = await db.execute(
        select(User.name, User.email, pro, func.count(), last_score, last_at)
        .join(FeatureEvent, FeatureEvent.user_id == User.id)
        .where(*checked)
        .group_by(User.id)
        .order_by(last_at.desc())
        .limit(MAX_CONTACTS)
    )
    rows = [
        AtsContact(
            kind="account",
            name=name,
            email=email,
            pro=is_pro,
            checks=checks,
            last_score=score,
            last_at=at,
            wants_tips=True,
        )
        for name, email, is_pro, checks, score, at in accounts.tuples()
    ]
    leads = await db.scalars(
        select(AtsLead).order_by(AtsLead.updated_at.desc()).limit(MAX_CONTACTS)
    )
    rows += [
        AtsContact(
            kind="resume" if lead.source == "resume" else "report_email",
            name=lead.name,
            email=lead.email,
            checks=1,
            last_score=lead.score,
            last_at=lead.updated_at,
            wants_tips=lead.wants_tips,
        )
        for lead in leads
    ]
    return sorted(rows, key=lambda row: row.last_at, reverse=True)
