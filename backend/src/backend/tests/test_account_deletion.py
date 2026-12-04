import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from backend.core import firebase_accounts, storage
from backend.core.encryption import encrypt_text
from backend.db.session import get_sessionmaker
from backend.modules.applications.models import Application
from backend.modules.billing.models import BillingOrder
from backend.modules.inbox import gmail
from backend.modules.inbox.models import Integration
from backend.modules.resumes.models import ResumeFile
from backend.modules.users.models import User
from backend.modules.waitlist.models import WaitlistEntry
from backend.tests.conftest import ClientFactory

ME = "/api/v1/users/me"
JOB = {"role": "Backend Engineer", "company": "Acme", "status": "applied"}


def email_of(client: AsyncClient) -> str:
    return f"{client.headers['x-test-uid']}@example.com"


@pytest.fixture
def outside(monkeypatch: pytest.MonkeyPatch) -> dict[str, list[str]]:
    """Stands in for Google, R2 and Firebase, and records what each was asked to remove."""
    seen: dict[str, list[str]] = {"revoked": [], "files": [], "sign_ins": []}

    async def revoke(token: str) -> None:
        seen["revoked"].append(token)

    async def delete_file(key: str) -> None:
        seen["files"].append(key)

    async def delete_sign_in(uid: str) -> None:
        seen["sign_ins"].append(uid)

    monkeypatch.setattr(gmail, "revoke", revoke)
    monkeypatch.setattr(storage, "delete_file", delete_file)
    monkeypatch.setattr(firebase_accounts, "delete_sign_in", delete_sign_in)
    return seen


async def test_a_user_deletes_their_own_account_and_only_theirs(
    make_client: ClientFactory, outside: dict[str, list[str]]
) -> None:
    owner, stranger = make_client(), make_client()
    for client in (owner, stranger):
        assert (await client.post("/api/v1/applications", json=JOB)).status_code == 201
    user_id = uuid.UUID((await owner.get(ME)).json()["id"])

    async with get_sessionmaker()() as db:
        db.add(
            Integration(
                user_id=user_id,
                account_email=email_of(owner),
                encrypted_refresh_token=encrypt_text("refresh"),
                scopes=gmail.SCOPE,
            )
        )
        db.add(
            ResumeFile(user_id=user_id, storage_key="resumes/x.pdf", filename="x.pdf", size_bytes=1)
        )
        db.add(WaitlistEntry(email=email_of(owner).upper(), client_hash="h"))
        order = BillingOrder(
            user_id=user_id,
            razorpay_order_id=f"order_{uuid.uuid4().hex[:12]}",
            plan="pro_month",
            amount=19900,
            currency="INR",
            status="paid",
            paid_at=datetime.now(UTC),
        )
        db.add(order)
        await db.commit()
        order_id = order.id

    wrong = await owner.delete(ME, params={"confirm_email": "someone@else.com"})
    assert wrong.status_code == 422
    done = await owner.delete(ME, params={"confirm_email": email_of(owner).upper()})
    assert done.status_code == 204

    async with get_sessionmaker()() as db:
        assert await db.get(User, user_id) is None
        mine = select(func.count()).select_from(Application).where(Application.user_id == user_id)
        assert await db.scalar(mine) == 0
        waiting = select(WaitlistEntry).where(func.lower(WaitlistEntry.email) == email_of(owner))
        assert (await db.scalars(waiting)).first() is None
        # The payment record stays for tax, no longer linked to the person.
        kept = await db.get(BillingOrder, order_id)
        assert kept is not None and kept.user_id is None
    assert outside == {
        "revoked": ["refresh"],
        "files": ["resumes/x.pdf"],
        "sign_ins": [owner.headers["x-test-uid"]],
    }
    # The other person's data is untouched.
    assert len((await stranger.get("/api/v1/applications")).json()["items"]) == 1


async def test_the_extension_cannot_delete_the_account(
    client: AsyncClient, outside: dict[str, list[str]]
) -> None:
    await client.get(ME)
    response = await client.delete(
        ME, params={"confirm_email": email_of(client)}, headers={"x-test-extension": "1"}
    )
    assert response.status_code == 403
    assert outside["sign_ins"] == []
