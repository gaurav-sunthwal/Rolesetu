"""Shared score cards and the admin Social section, through the API and database.

Skipped until migration c3e8a1f4d2b9 has been applied to the database the
tests use.
"""

import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, text

from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.main import app
from backend.modules.matches.models import Job, Match
from backend.modules.social import publisher, repository
from backend.modules.social.models import SocialAccount, SocialPost
from backend.modules.social.platforms.base import PostRejectedError, Published
from backend.tests.conftest import ClientFactory

API = "/api/v1"


@pytest.fixture(autouse=True)
async def _needs_tables() -> None:
    async with get_sessionmaker()() as db:
        found = await db.execute(text("select to_regclass('public.social_posts')"))
        if found.scalar_one() is None:
            pytest.skip("Apply migration c3e8a1f4d2b9 to run these tests.")


async def user_id_of(client: AsyncClient) -> uuid.UUID:
    response = await client.get(f"{API}/users/me")
    return uuid.UUID(response.json()["id"])


async def add_match(client: AsyncClient, *, status: str = "completed") -> uuid.UUID:
    user_id = await user_id_of(client)
    async with get_sessionmaker()() as db:
        job = Job(
            id=uuid.uuid4(),
            user_id=user_id,
            role="Backend Engineer",
            company="Acme",
            jd_text="x" * 300,
            content_hash=uuid.uuid4().hex,
        )
        match = Match(
            id=uuid.uuid4(),
            user_id=user_id,
            job_id=job.id,
            profile_version=1,
            status=status,
            score=82 if status == "completed" else None,
            skill_results=[
                {"name": "Go", "required": True, "verdict": "strong"},
                {"name": "Kubernetes", "required": True, "verdict": "missing"},
            ],
            gaps=["Kubernetes"],
        )
        db.add_all([job, match])
        await db.commit()
        return match.id


def anonymous() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def test_a_shared_score_is_public_and_can_be_taken_back(client: AsyncClient) -> None:
    match_id = await add_match(client)
    first = await client.post(f"{API}/matches/{match_id}/share", json={})
    assert first.status_code == 200
    card = first.json()
    assert card["score"] == 82
    assert card["matched"] == ["Go"]
    assert card["gaps"] == []  # hidden unless asked for

    again = await client.post(f"{API}/matches/{match_id}/share", json={"show_gaps": True})
    assert again.json()["slug"] == card["slug"]
    assert again.json()["gaps"] == ["Kubernetes"]

    async with anonymous() as visitor:
        public = await visitor.get(f"{API}/public/shares/{card['slug']}")
        assert public.status_code == 200
        assert set(public.json()) == {
            "slug",
            "role",
            "company",
            "score",
            "matched",
            "gaps",
            "created_at",
        }

        assert (await client.delete(f"{API}/shares/{card['slug']}")).status_code == 204
        assert (await visitor.get(f"{API}/public/shares/{card['slug']}")).status_code == 404


async def test_only_the_owner_can_share_or_unshare(make_client: ClientFactory) -> None:
    owner, other = make_client(), make_client()
    match_id = await add_match(owner)
    assert (await other.post(f"{API}/matches/{match_id}/share", json={})).status_code == 404
    slug = (await owner.post(f"{API}/matches/{match_id}/share", json={})).json()["slug"]
    assert (await other.delete(f"{API}/shares/{slug}")).status_code == 404


async def test_an_unfinished_check_cannot_be_shared(client: AsyncClient) -> None:
    match_id = await add_match(client, status="pending")
    assert (await client.post(f"{API}/matches/{match_id}/share", json={})).status_code == 409


@pytest.fixture
async def admin(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient]:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    email = f"{client.headers['x-test-uid']}@example.com"
    monkeypatch.setattr(get_settings(), "admin_emails", [email])
    yield client
    async with get_sessionmaker()() as db:
        await db.execute(delete(SocialPost).where(SocialPost.created_by == email))
        await db.execute(delete(SocialAccount).where(SocialAccount.connected_by == email))
        await db.commit()


async def add_account(admin: AsyncClient, platform: str) -> uuid.UUID:
    account = SocialAccount(
        id=uuid.uuid4(),
        platform=platform,
        external_id=uuid.uuid4().hex,
        name=f"Test {platform}",
        access_token="not-a-real-token",
        connected_by=f"{admin.headers['x-test-uid']}@example.com",
        status="active",
    )
    async with get_sessionmaker()() as db:
        db.add(account)
        await db.commit()
    return account.id


async def test_social_is_admin_only(client: AsyncClient) -> None:
    assert (await client.get(f"{API}/admin/social")).status_code == 403
    assert (await client.get(f"{API}/admin/social/posts")).status_code == 403


async def test_a_draft_is_only_posted_once_approved(
    admin: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    linkedin_id = await add_account(admin, "linkedin")
    instagram_id = await add_account(admin, "instagram")

    refused = await admin.post(
        f"{API}/admin/social/posts", json={"text": "Hi", "account_ids": [str(instagram_id)]}
    )
    assert refused.status_code == 422  # Instagram needs an image or a video

    draft = (
        await admin.post(
            f"{API}/admin/social/posts",
            json={"text": "Know your fit #jobs", "account_ids": [str(linkedin_id)]},
        )
    ).json()
    assert draft["status"] == "draft"

    sent: list[str] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        sent.append(post.text)
        return Published(url="https://www.linkedin.com/feed/update/urn:li:share:1/")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    # Only this test's post: the database may hold real queued posts.
    ours = [uuid.UUID(draft["id"])]
    now = datetime.now(UTC)
    await publisher.publish_due(now + timedelta(minutes=1), only=ours)
    assert sent == []  # a draft is never published

    later = (now + timedelta(hours=1)).isoformat()
    scheduled = await admin.post(
        f"{API}/admin/social/posts/{draft['id']}/schedule", json={"at": later}
    )
    assert scheduled.json()["status"] == "scheduled"
    await publisher.publish_due(now + timedelta(minutes=1), only=ours)
    assert sent == []  # not yet its time

    await publisher.publish_due(now + timedelta(hours=2), only=ours)
    assert sent == ["Know your fit #jobs"]
    page = (await admin.get(f"{API}/admin/social/posts")).json()
    post = next(item for item in page["items"] if item["id"] == draft["id"])
    assert post["status"] == "posted"
    assert post["targets"][0]["external_url"].startswith("https://www.linkedin.com/")


async def test_a_refused_post_is_reported_and_can_be_retried(
    admin: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    account_id = await add_account(admin, "facebook")
    draft = (
        await admin.post(
            f"{API}/admin/social/posts", json={"text": "Hi", "account_ids": [str(account_id)]}
        )
    ).json()

    async def refuse(account: SocialAccount, post: SocialPost) -> Published:
        raise PostRejectedError("Meta refused the post: duplicate")

    monkeypatch.setattr(publisher, "send_to_platform", refuse)
    await admin.post(f"{API}/admin/social/posts/{draft['id']}/schedule", json={})
    await publisher.publish_due(
        datetime.now(UTC) + timedelta(seconds=5), only=[uuid.UUID(draft["id"])]
    )

    page = (await admin.get(f"{API}/admin/social/posts")).json()
    post = next(item for item in page["items"] if item["id"] == draft["id"])
    assert post["status"] == "failed"
    assert "duplicate" in post["targets"][0]["error"]

    retried = await admin.post(f"{API}/admin/social/posts/{draft['id']}/retry")
    assert retried.json()["status"] == "scheduled"
    assert retried.json()["targets"][0]["status"] == "pending"


# --- reels, the queue and the numbers ---------------------------------------------

REEL = "social/videos/" + "b" * 32 + ".mp4"


@pytest.fixture
def no_storage(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Keeps reel files away from the real bucket; records what was stored or removed."""
    from backend.core import storage

    touched: list[str] = []

    async def put_stream(key: str, stream: object, *, content_type: str) -> None:
        touched.append(f"put {key}")

    async def signed_url(key: str, *, content_type: str, expires_in: int) -> str:
        return f"https://r2.example.com/{key}?sig=1"

    async def delete_file(key: str) -> None:
        touched.append(f"delete {key}")

    async def signed_upload_url(key: str, *, content_type: str, expires_in: int) -> str:
        return f"https://r2.example.com/{key}?upload=1"

    async def file_size(key: str) -> int | None:
        return None if key.endswith("0" * 32 + ".mp4") else 2048

    async def read_start(key: str, length: int) -> bytes:
        # A key with "c" in it stands for a file that is not an MP4.
        return b"\x89PNG\r\n\x1a\n...." if "c" * 32 in key else b"\x00\x00\x00\x20ftypisom"

    monkeypatch.setattr(storage, "put_stream", put_stream)
    monkeypatch.setattr(storage, "signed_url", signed_url)
    monkeypatch.setattr(storage, "delete_file", delete_file)
    monkeypatch.setattr(storage, "signed_upload_url", signed_upload_url)
    monkeypatch.setattr(storage, "file_size", file_size)
    monkeypatch.setattr(storage, "read_start", read_start)
    return touched


async def test_new_social_routes_are_admin_only(client: AsyncClient) -> None:
    assert (await client.get(f"{API}/admin/social/dashboard")).status_code == 403
    assert (await client.get(f"{API}/admin/social/reels")).status_code == 403
    assert (await client.post(f"{API}/admin/social/check-now")).status_code == 403
    assert (await client.get(f"{API}/admin/social/stats")).status_code == 403
    assert (await client.post(f"{API}/admin/social/stats/refresh")).status_code == 403
    files = {"file": ("r.mp4", b"\x00\x00\x00\x20ftypisom", "video/mp4")}
    assert (await client.post(f"{API}/admin/social/videos", files=files)).status_code == 403
    upload_url = f"{API}/admin/social/videos/upload-url"
    assert (await client.post(upload_url, json={"size_bytes": 10})).status_code == 403


async def test_a_reel_upload_must_be_an_mp4(admin: AsyncClient, no_storage: list[str]) -> None:
    png = {"file": ("r.mp4", b"\x89PNG\r\n\x1a\n" + b"0" * 20, "video/mp4")}
    assert (await admin.post(f"{API}/admin/social/videos", files=png)).status_code == 422

    mp4 = {"file": ("r.mp4", b"\x00\x00\x00\x20ftypisom" + b"0" * 100, "video/mp4")}
    stored = (await admin.post(f"{API}/admin/social/videos", files=mp4)).json()
    assert stored["key"].startswith("social/videos/")
    assert stored["url"].startswith("https://r2.example.com/")
    assert no_storage == [f"put {stored['key']}"]


async def test_a_reel_can_be_uploaded_straight_to_storage(
    admin: AsyncClient, no_storage: list[str]
) -> None:
    too_big = await admin.post(f"{API}/admin/social/videos/upload-url", json={"size_bytes": 10**12})
    assert too_big.status_code == 422

    started = (
        await admin.post(f"{API}/admin/social/videos/upload-url", json={"size_bytes": 2048})
    ).json()
    assert started["key"].startswith("social/videos/")
    assert started["upload_url"].startswith("https://r2.example.com/")

    confirmed = await admin.post(f"{API}/admin/social/videos/confirm", json={"key": started["key"]})
    assert confirmed.json()["size_bytes"] == 2048

    missing = "social/videos/" + "0" * 32 + ".mp4"
    assert (
        await admin.post(f"{API}/admin/social/videos/confirm", json={"key": missing})
    ).status_code == 422

    not_mp4 = "social/videos/" + "c" * 32 + ".mp4"
    refused = await admin.post(f"{API}/admin/social/videos/confirm", json={"key": not_mp4})
    assert refused.status_code == 422
    assert f"delete {not_mp4}" in no_storage

    forged = await admin.post(f"{API}/admin/social/videos/confirm", json={"key": "../secrets"})
    assert forged.status_code == 422


async def test_a_reel_goes_to_instagram_and_youtube_and_is_measured(
    admin: AsyncClient, no_storage: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    from backend.modules.social.platforms.base import Stats

    instagram_id = await add_account(admin, "instagram")
    youtube_id = await add_account(admin, "youtube")
    accounts = [str(instagram_id), str(youtube_id)]

    untitled = await admin.post(
        f"{API}/admin/social/posts",
        json={"text": "POV", "video_key": REEL, "account_ids": accounts},
    )
    assert untitled.status_code == 422  # YouTube needs a title

    draft = (
        await admin.post(
            f"{API}/admin/social/posts",
            json={
                "text": "POV: subah ka pehla email",
                "video_key": REEL,
                "youtube_title": "POV #shorts",
                "account_ids": accounts,
            },
        )
    ).json()
    assert draft["video_url"].startswith("https://r2.example.com/")

    # Scheduled, then moved to a new time without going back to a draft.
    now = datetime.now(UTC)
    ours = [uuid.UUID(draft["id"])]
    first = (now + timedelta(hours=5)).isoformat()
    await admin.post(f"{API}/admin/social/posts/{draft['id']}/schedule", json={"at": first})
    moved = (now + timedelta(hours=1)).isoformat()
    rescheduled = await admin.post(
        f"{API}/admin/social/posts/{draft['id']}/schedule", json={"at": moved}
    )
    assert rescheduled.json()["status"] == "scheduled"
    assert rescheduled.json()["scheduled_at"].startswith(moved[:16])

    queue = (await admin.get(f"{API}/admin/social/posts?view=queue")).json()
    assert draft["id"] in [item["id"] for item in queue["items"]]

    sent: list[tuple[str, str | None]] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        sent.append((account.platform, post.video_key))
        return Published(url=f"https://{account.platform}.example.com/1", external_id="ext1")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    await publisher.publish_due(now + timedelta(hours=2), only=ours)
    assert sorted(sent) == [("instagram", REEL), ("youtube", REEL)]

    posted = (await admin.get(f"{API}/admin/social/posts?view=posted")).json()
    assert draft["id"] in [item["id"] for item in posted["items"]]
    queue = (await admin.get(f"{API}/admin/social/posts?view=queue")).json()
    assert draft["id"] not in [item["id"] for item in queue["items"]]

    async def numbers(account: SocialAccount, target: object) -> Stats:
        if account.platform == "instagram":
            return Stats(views=100, reach=90, likes=3, shares=1, saves=2, avg_watch_ms=3000)
        return Stats(views=50, likes=1, comments=0)

    async def followers(account: SocialAccount) -> int:
        return 4

    monkeypatch.setattr(publisher, "_read_numbers", numbers)
    monkeypatch.setattr(publisher, "_read_followers", followers)
    assert await publisher.refresh_numbers(now + timedelta(hours=3)) >= 2

    post = next(
        item
        for item in (await admin.get(f"{API}/admin/social/posts?view=posted")).json()["items"]
        if item["id"] == draft["id"]
    )
    by_platform = {target["platform"]: target for target in post["targets"]}
    assert by_platform["instagram"]["avg_watch_ms"] == 3000
    assert by_platform["youtube"]["views"] == 50

    stats = (await admin.get(f"{API}/admin/social/stats?days=7")).json()
    totals = {row["platform"]: row for row in stats["platforms"]}
    assert totals["instagram"]["views"] >= 100
    assert totals["instagram"]["avg_watch_seconds"] is not None
    assert stats["refreshed_at"] is not None
    assert 4 in [account["followers"] for account in stats["accounts"]]

    # Numbers are not read again within six hours.
    assert await publisher.refresh_numbers(now + timedelta(hours=4)) == 0

    # A later reading: the table shows what changed since the previous one.
    async def more(account: SocialAccount, target: object) -> Stats:
        return Stats(views=160 if account.platform == "instagram" else 70, likes=4)

    monkeypatch.setattr(publisher, "_read_numbers", more)
    await publisher.refresh_numbers(now + timedelta(hours=10))
    reels = (await admin.get(f"{API}/admin/social/reels")).json()
    reel = next(item for item in reels if item["id"] == draft["id"])
    assert reel["views"] == 230
    assert reel["views_by_platform"] == {"instagram": 160, "youtube": 70}
    assert reel["views_since_refresh"] == 80
    assert reel["title"] == "POV #shorts"

    board = (await admin.get(f"{API}/admin/social/dashboard")).json()
    assert board["total_views"] >= 230
    assert board["posted_total"] >= 1


async def test_post_now_is_checked_straight_away(
    admin: AsyncClient, no_storage: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    instagram_id = await add_account(admin, "instagram")
    draft = (
        await admin.post(
            f"{API}/admin/social/posts",
            json={"text": "Now", "video_key": REEL, "account_ids": [str(instagram_id)]},
        )
    ).json()
    sent: list[str] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        sent.append(post.text)
        return Published(url="https://instagram.example.com/2", external_id="m2")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    checks: list[object] = []

    async def fake_publish_due(*args: object, **kwargs: object) -> int:
        checks.append((args, kwargs))
        return 0

    # Whether it goes out now depends on the whole queue (three hours since the last
    # post); the spacing itself is tested on publish_due below.
    monkeypatch.setattr(publisher, "publish_due", fake_publish_due)
    scheduled = await admin.post(f"{API}/admin/social/posts/{draft['id']}/schedule", json={})
    assert scheduled.json()["status"] == "scheduled"
    assert checks == [((), {})]  # checked straight away, with no exceptions to spacing


async def test_deleting_a_reel_post_removes_its_video(
    admin: AsyncClient, no_storage: list[str]
) -> None:
    instagram_id = await add_account(admin, "instagram")
    draft = (
        await admin.post(
            f"{API}/admin/social/posts",
            json={"text": "x", "video_key": REEL, "account_ids": [str(instagram_id)]},
        )
    ).json()
    assert (await admin.delete(f"{API}/admin/social/posts/{draft['id']}")).status_code == 204
    assert f"delete {REEL}" in no_storage


async def test_the_wake_up_route_needs_the_shared_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ticks: list[bool] = []

    async def fake_tick() -> None:
        ticks.append(True)

    monkeypatch.setattr(publisher, "tick", fake_tick)
    url = f"{API}/internal/social/tick"
    async with anonymous() as visitor:
        monkeypatch.setattr(get_settings(), "cron_secret", None)
        assert (await visitor.post(url, headers={"x-cron-secret": "x"})).status_code == 404
        monkeypatch.setattr(get_settings(), "cron_secret", "s3cret")
        assert (await visitor.post(url)).status_code == 404
        assert (await visitor.post(url, headers={"x-cron-secret": "wrong"})).status_code == 404
        assert (await visitor.post(url, headers={"x-cron-secret": "s3cret"})).status_code == 202
    assert ticks == [True]


async def test_dragging_the_queue_swaps_times_not_posts(admin: AsyncClient) -> None:
    instagram_id = await add_account(admin, "instagram")
    now = datetime.now(UTC)
    ids: list[str] = []
    for hours in (1, 2, 3):
        draft = (
            await admin.post(
                f"{API}/admin/social/posts",
                json={
                    "text": f"reel {hours}",
                    "image_url": "https://x.example.com/a.jpg",
                    "account_ids": [str(instagram_id)],
                },
            )
        ).json()
        at = (now + timedelta(hours=hours)).isoformat()
        await admin.post(f"{API}/admin/social/posts/{draft['id']}/schedule", json={"at": at})
        ids.append(draft["id"])

    before = {
        item["id"]: item["scheduled_at"]
        for item in (await admin.get(f"{API}/admin/social/posts?view=queue")).json()["items"]
    }
    moved = await admin.post(
        f"{API}/admin/social/queue/order", json={"post_ids": [ids[2], ids[0], ids[1]]}
    )
    assert moved.status_code == 200
    after = {item["id"]: item["scheduled_at"] for item in moved.json()}
    times = sorted(before[i] for i in ids)
    assert [after[ids[2]], after[ids[0]], after[ids[1]]] == times

    twice = await admin.post(f"{API}/admin/social/queue/order", json={"post_ids": [ids[0], ids[0]]})
    assert twice.status_code == 422
    await admin.post(f"{API}/admin/social/posts/{ids[0]}/unschedule")
    draft_in = await admin.post(
        f"{API}/admin/social/queue/order", json={"post_ids": [ids[0], ids[1]]}
    )
    assert draft_in.status_code == 409


async def test_reordering_is_admin_only(client: AsyncClient) -> None:
    body = {"post_ids": [str(uuid.uuid4()), str(uuid.uuid4())]}
    assert (await client.post(f"{API}/admin/social/queue/order", json=body)).status_code == 403


# --- after downtime: one post at a time, two hours apart ----------------------------


async def scheduled_posts(
    admin: AsyncClient, account_id: uuid.UUID, texts: list[str]
) -> list[uuid.UUID]:
    """Posts scheduled in the past, oldest first: what piles up while the API is down."""
    ids: list[uuid.UUID] = []
    for hours_ago, words in zip(range(len(texts) + 2, 2, -1), texts, strict=True):
        draft = (
            await admin.post(
                f"{API}/admin/social/posts", json={"text": words, "account_ids": [str(account_id)]}
            )
        ).json()
        async with get_sessionmaker()() as db:
            post = await db.get(SocialPost, uuid.UUID(draft["id"]))
            assert post is not None
            post.status, post.scheduled_at = (
                "scheduled",
                datetime.now(UTC) - timedelta(hours=hours_ago),
            )
            await db.commit()
        ids.append(uuid.UUID(draft["id"]))
    return ids


@pytest.fixture
def sent(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    texts: list[str] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        texts.append(post.text)
        return Published(url="https://www.linkedin.com/feed/update/urn:li:share:9/")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    return texts


async def test_posts_that_piled_up_go_out_one_at_a_time(
    admin: AsyncClient, sent: list[str]
) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["first", "second", "third"])

    now = datetime.now(UTC)
    assert await publisher.publish_due(now, only=ours) == 1
    assert sent == ["first"]  # the oldest, and only that one

    # The next checks within three hours of it hold the rest back.
    assert await publisher.publish_due(now + timedelta(minutes=10), only=ours) == 0
    assert await publisher.publish_due(now + timedelta(minutes=170), only=ours) == 0
    assert sent == ["first"]

    assert await publisher.publish_due(now + timedelta(hours=3, minutes=1), only=ours) == 1
    assert sent == ["first", "second"]


async def test_a_retry_waits_its_turn_too(admin: AsyncClient, sent: list[str]) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["one", "two"])

    now = datetime.now(UTC)
    assert await publisher.publish_due(now, only=ours) == 1
    assert sent == ["one"]

    # A post already tried once is still another post going up: it waits.
    async with get_sessionmaker()() as db:
        await db.execute(
            text("UPDATE social_post_targets SET attempts = 1 WHERE post_id = :id"),
            {"id": ours[1]},
        )
        await db.commit()
    assert await publisher.publish_due(now + timedelta(minutes=20), only=ours) == 0
    assert await publisher.publish_due(now + timedelta(hours=3, minutes=1), only=ours) == 1
    assert sent == ["one", "two"]


async def test_nothing_new_goes_out_while_a_post_is_being_sent(
    admin: AsyncClient, sent: list[str]
) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["sending", "waiting"])
    async with get_sessionmaker()() as db:
        await db.execute(
            text("UPDATE social_posts SET status = 'publishing' WHERE id = :id"), {"id": ours[0]}
        )
        await db.commit()

    # Another check at the same moment (the hourly timer, the wake-up, "Check now").
    assert await publisher.publish_due(datetime.now(UTC), only=ours) == 0
    # "Upload now" does not start a second send alongside it either.
    refused = await admin.post(f"{API}/admin/social/posts/{ours[1]}/upload-now")
    assert refused.status_code == 409
    assert sent == []
    await _set_status(ours[0], "scheduled")  # leave nothing "sending" for other tests


async def _set_status(post_id: uuid.UUID, status: str) -> None:
    async with get_sessionmaker()() as db:
        await db.execute(
            text("UPDATE social_posts SET status = :status WHERE id = :id"),
            {"status": status, "id": post_id},
        )
        await db.commit()


async def test_upload_now_skips_the_three_hour_wait(admin: AsyncClient, sent: list[str]) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["first", "pushed"])
    assert await publisher.publish_due(datetime.now(UTC), only=ours) == 1
    assert sent == ["first"]

    response = await admin.post(f"{API}/admin/social/posts/{ours[1]}/upload-now")
    assert response.status_code == 202
    assert sent == ["first", "pushed"]  # straight away, minutes after the last post


async def test_upload_now_resends_only_where_it_failed(admin: AsyncClient, sent: list[str]) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["missed"])
    async with get_sessionmaker()() as db:
        await db.execute(
            text(
                "UPDATE social_post_targets SET status = 'failed', attempts = 3,"
                " error = 'expired' WHERE post_id = :id"
            ),
            {"id": ours[0]},
        )
        await db.commit()
    await _set_status(ours[0], "failed")

    assert (await admin.post(f"{API}/admin/social/posts/{ours[0]}/upload-now")).status_code == 202
    assert sent == ["missed"]
    again = await admin.post(f"{API}/admin/social/posts/{ours[0]}/upload-now")
    assert again.status_code == 409  # already up everywhere


async def test_reconnecting_an_account_puts_its_failed_posts_back_in_the_queue(
    admin: AsyncClient, sent: list[str]
) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["missed"])
    async with get_sessionmaker()() as db:
        await db.execute(
            text(
                "UPDATE social_post_targets SET status = 'failed', attempts = 3,"
                " error = 'expired' WHERE post_id = :id"
            ),
            {"id": ours[0]},
        )
        await db.execute(
            text("UPDATE social_posts SET status = 'failed' WHERE id = :id"), {"id": ours[0]}
        )
        assert await repository.requeue_failed(db, [account_id]) == 1
        await db.commit()

    assert await publisher.publish_due(datetime.now(UTC), only=ours) == 1
    assert sent == ["missed"]


async def test_upload_now_to_one_platform(
    admin: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    linkedin_id = await add_account(admin, "linkedin")
    youtube_id = await add_account(admin, "youtube")
    ours = await scheduled_posts(admin, linkedin_id, ["both failed"])
    async with get_sessionmaker()() as db:
        await db.execute(
            text(
                "INSERT INTO social_post_targets (id, post_id, account_id, status, attempts)"
                " VALUES (gen_random_uuid(), :post, :account, 'pending', 0)"
            ),
            {"post": ours[0], "account": youtube_id},
        )
        await db.execute(
            text("UPDATE social_post_targets SET status = 'failed' WHERE post_id = :id"),
            {"id": ours[0]},
        )
        await db.commit()
    await _set_status(ours[0], "failed")

    platforms: list[str] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        platforms.append(account.platform)
        return Published(url=f"https://{account.platform}.example.com/1", external_id="x")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    url = f"{API}/admin/social/posts/{ours[0]}/upload-now"

    assert (await admin.post(url, params={"platform": "youtube"})).status_code == 202
    assert platforms == ["youtube"]  # LinkedIn left alone
    assert (await admin.post(url, params={"platform": "youtube"})).status_code == 409  # up there
    assert (await admin.post(url, params={"platform": "linkedin"})).status_code == 202
    assert platforms == ["youtube", "linkedin"]


async def test_upload_now_adds_a_platform_the_post_was_not_queued_for(
    admin: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with get_sessionmaker()() as db:  # Pages left by other tests
        await db.execute(
            text("UPDATE social_accounts SET status = 'expired' WHERE platform = 'facebook'")
        )
        await db.commit()
    linkedin_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, linkedin_id, ["made before Facebook"])
    url = f"{API}/admin/social/posts/{ours[0]}/upload-now"
    assert (await admin.post(url, params={"platform": "facebook"})).status_code == 422

    platforms: list[str] = []

    async def fake_send(account: SocialAccount, post: SocialPost) -> Published:
        platforms.append(account.platform)
        return Published(url=f"https://{account.platform}.example.com/1", external_id="x")

    monkeypatch.setattr(publisher, "send_to_platform", fake_send)
    page = await add_account(admin, "facebook")
    other_page = await add_account(admin, "facebook")
    # Two Pages from one login: it never guesses which.
    assert (await admin.post(url, params={"platform": "facebook"})).status_code == 422
    async with get_sessionmaker()() as db:
        await db.execute(
            text("UPDATE social_accounts SET status = 'expired' WHERE id = :id"),
            {"id": other_page},
        )
        await db.commit()

    response = await admin.post(url, params={"platform": "facebook"})
    assert response.status_code == 202
    assert platforms == ["facebook"]
    targets = {t["account_id"] for t in response.json()["targets"]}
    assert str(page) in targets
    assert (await admin.post(url, params={"platform": "facebook"})).status_code == 409


async def test_a_reel_up_on_one_platform_counts_while_it_waits_for_another(
    admin: AsyncClient, sent: list[str]
) -> None:
    account_id = await add_account(admin, "linkedin")
    ours = await scheduled_posts(admin, account_id, ["up on one"])
    assert await publisher.publish_due(datetime.now(UTC), only=ours) == 1
    # Queued again to go up on another platform (a catch-up), so it is "scheduled".
    await _set_status(ours[0], "scheduled")

    posted = (await admin.get(f"{API}/admin/social/posts", params={"view": "posted"})).json()
    assert str(ours[0]) in [item["id"] for item in posted["items"]]
    reels = (await admin.get(f"{API}/admin/social/reels")).json()
    assert str(ours[0]) in [row["id"] for row in reels]
