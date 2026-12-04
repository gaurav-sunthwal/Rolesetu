import hmac
import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Query, UploadFile
from fastapi.responses import RedirectResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.exceptions import ConflictError, NotFoundError
from backend.core.pagination import Page
from backend.db.session import get_db
from backend.modules.admin.dependencies import Admin, get_admin
from backend.modules.social import images, publisher, service
from backend.modules.social.platforms.base import PostRejectedError
from backend.modules.social.schemas import (
    ConnectUrl,
    ImageUploaded,
    Platform,
    PostView,
    Provider,
    QueueOrder,
    ReelStats,
    RefreshStarted,
    ScheduleRequest,
    SocialDashboard,
    SocialOverview,
    SocialPostRead,
    SocialPostWrite,
    SocialStats,
    VideoConfirm,
    VideoUploaded,
    VideoUploadRequest,
    VideoUploadUrl,
)

logger = logging.getLogger(__name__)
router = APIRouter(tags=["social"])
admin_router = APIRouter(prefix="/admin/social", tags=["social"])

Limit = Annotated[int, Query(ge=1, le=100)]


@admin_router.get("", response_model=SocialOverview)
async def read_overview(
    _: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SocialOverview:
    """Which platforms are set up on the server, and the accounts connected."""
    return await service.overview(db)


@admin_router.get("/{provider}/connect-url", response_model=ConnectUrl)
async def read_connect_url(provider: Provider, admin: Admin = Depends(get_admin)) -> ConnectUrl:
    return ConnectUrl(url=service.connect_url(admin, provider))


@admin_router.get("/{provider}/callback", include_in_schema=False)
async def connect_callback(
    provider: Provider,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> RedirectResponse:
    """The platform sends the browser here after its consent screen, without
    our login header: the admin is known from the encrypted `state`. The
    browser always goes back to the Social page with the outcome.
    """
    back = f"{get_settings().admin_url.rstrip('/')}/social?provider={provider}&result="
    if error or not code or not state:
        return RedirectResponse(f"{back}denied")
    try:
        count = await service.finish_connecting(db, provider=provider, code=code, state=state)
    except service.InvalidConnectStateError:
        return RedirectResponse(f"{back}expired")
    except PostRejectedError as exc:
        # The platform's explanation stays in the log (it holds no token).
        logger.warning("Connecting %s failed: %s", provider, exc)
        return RedirectResponse(f"{back}refused")
    except Exception:
        logger.exception("Connecting %s failed", provider)
        return RedirectResponse(f"{back}failed")
    return RedirectResponse(f"{back}{'connected' if count else 'none'}")


@admin_router.delete("/accounts/{account_id}", status_code=204)
async def disconnect_account(
    account_id: uuid.UUID, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> None:
    await service.disconnect(db, admin=admin, account_id=account_id)


@admin_router.post("/images", response_model=ImageUploaded)
async def upload_image(file: UploadFile, _: Admin = Depends(get_admin)) -> ImageUploaded:
    """Stores an image for a post. Returns its public link, made a JPEG."""
    data = await file.read(images.MAX_UPLOAD_BYTES + 1)
    return ImageUploaded(url=await service.upload_image(data))


@admin_router.post("/videos/upload-url", response_model=VideoUploadUrl)
async def start_video_upload(
    payload: VideoUploadRequest, _: Admin = Depends(get_admin)
) -> VideoUploadUrl:
    """A link to upload a reel straight to storage. Confirm the key afterwards."""
    return await service.start_video_upload(payload.size_bytes)


@admin_router.post("/videos/confirm", response_model=VideoUploaded)
async def confirm_video(payload: VideoConfirm, _: Admin = Depends(get_admin)) -> VideoUploaded:
    """Checks a reel uploaded with an upload link. Returns its key and a preview link."""
    return await service.confirm_video(payload.key)


@admin_router.post("/videos", response_model=VideoUploaded)
async def upload_video(file: UploadFile, _: Admin = Depends(get_admin)) -> VideoUploaded:
    """Stores a reel (MP4) sent through the API, when a direct upload is not possible."""
    return await service.upload_video(file)


@admin_router.get("/posts", response_model=Page[SocialPostRead])
async def list_posts(
    cursor: str | None = None,
    limit: Limit = 25,
    view: PostView = "all",
    _: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> Page[SocialPostRead]:
    """Newest first. `view=queue`: not yet up everywhere; `view=posted`: up somewhere."""
    return await service.list_posts(db, cursor=cursor, limit=limit, view=view)


@admin_router.get("/stats", response_model=SocialStats)
async def read_stats(
    days: Annotated[int, Query(ge=1, le=365)] = 30,
    _: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> SocialStats:
    """Each platform's totals for posts that went up in the last `days` days."""
    return await service.stats(db, days=days)


@admin_router.get("/dashboard", response_model=SocialDashboard)
async def read_dashboard(
    _: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SocialDashboard:
    """The totals at the top of the Social page: views (and the last 24 hours'), likes,
    what was posted, and what is next."""
    return await service.dashboard(db)


@admin_router.get("/reels", response_model=list[ReelStats])
async def read_reel_stats(
    limit: Limit = 50, _: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> list[ReelStats]:
    """The newest `limit` posted reels and posts with their numbers, most viewed first.
    A ranking, so it is a bounded list rather than pages."""
    return await service.reel_stats(db, limit=limit)


@admin_router.post("/queue/order", response_model=list[SocialPostRead])
async def reorder_queue(
    payload: QueueOrder, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> list[SocialPostRead]:
    """Reorders scheduled posts: the times stay, the posts move into them."""
    return await service.reorder_queue(db, admin=admin, post_ids=payload.post_ids)


@admin_router.post("/check-now", response_model=RefreshStarted, status_code=202)
async def check_now(
    background_tasks: BackgroundTasks, _: Admin = Depends(get_admin)
) -> RefreshStarted:
    """Posts anything due and reads stale numbers now, instead of at the next hourly check."""
    background_tasks.add_task(publisher.tick)
    return RefreshStarted(started=True)


@admin_router.post("/stats/refresh", response_model=RefreshStarted, status_code=202)
async def refresh_stats(
    background_tasks: BackgroundTasks, _: Admin = Depends(get_admin)
) -> RefreshStarted:
    """Reads every recent post's numbers again now. Takes a few seconds; the
    page reloads the stats afterwards."""
    background_tasks.add_task(publisher.refresh_numbers, force=True)
    return RefreshStarted(started=True)


@admin_router.post("/posts", response_model=SocialPostRead, status_code=201)
async def create_post(
    payload: SocialPostWrite, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SocialPostRead:
    """Saves a draft. Nothing is posted until the draft is scheduled."""
    return await service.create_post(db, admin=admin, payload=payload)


@admin_router.put("/posts/{post_id}", response_model=SocialPostRead)
async def update_post(
    post_id: uuid.UUID,
    payload: SocialPostWrite,
    admin: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> SocialPostRead:
    return await service.update_post(db, admin=admin, post_id=post_id, payload=payload)


@admin_router.post("/posts/{post_id}/schedule", response_model=SocialPostRead)
async def schedule_post(
    post_id: uuid.UUID,
    payload: ScheduleRequest,
    background_tasks: BackgroundTasks,
    admin: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> SocialPostRead:
    """Approves a draft to go out at the given time, or now. A scheduled post can
    be given a new time the same way."""
    post = await service.schedule(db, admin=admin, post_id=post_id, at=payload.at)
    if payload.at is None:
        # "Post now" is checked straight away rather than at the next hourly check,
        # but still waits its turn: one post at a time, three hours apart. Saved
        # first, so the publisher finds it.
        await db.commit()
        background_tasks.add_task(publisher.publish_due)
    return post


@admin_router.post("/posts/{post_id}/upload-now", response_model=SocialPostRead, status_code=202)
async def upload_now(
    post_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    platform: Platform | None = None,
    admin: Admin = Depends(get_admin),
    db: AsyncSession = Depends(get_db),
) -> SocialPostRead:
    """Sends this post now, skipping the three-hour wait, to every account it is not
    up on yet (or only those on `platform`). Never while another post is being sent."""
    post = await service.prepare_upload_now(db, admin=admin, post_id=post_id, platform=platform)
    await db.commit()
    if not await publisher.claim_now(post_id):
        raise ConflictError(
            "Another reel is uploading right now. Press Upload now again in a minute to"
            " send this one; until then it waits in the queue."
        )
    background_tasks.add_task(publisher.send_claimed, post_id, platform)
    return post.model_copy(update={"status": "publishing"})


@admin_router.post("/posts/{post_id}/unschedule", response_model=SocialPostRead)
async def unschedule_post(
    post_id: uuid.UUID, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SocialPostRead:
    return await service.unschedule(db, admin=admin, post_id=post_id)


@admin_router.post("/posts/{post_id}/retry", response_model=SocialPostRead)
async def retry_post(
    post_id: uuid.UUID, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> SocialPostRead:
    return await service.retry(db, admin=admin, post_id=post_id)


@admin_router.delete("/posts/{post_id}", status_code=204)
async def delete_post(
    post_id: uuid.UUID, admin: Admin = Depends(get_admin), db: AsyncSession = Depends(get_db)
) -> None:
    await service.delete_post(db, admin=admin, post_id=post_id)


@router.post("/internal/social/tick", status_code=202, include_in_schema=False)
async def tick(
    background_tasks: BackgroundTasks,
    x_cron_secret: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    """Called by the outside scheduler to wake the API: posts what is due and
    refreshes numbers, in the background. Off unless CRON_SECRET is set."""
    secret = get_settings().cron_secret
    # Compared as bytes: compare_digest raises on the non-ASCII text a caller could send.
    if (
        not secret
        or not x_cron_secret
        or not hmac.compare_digest(secret.encode(), x_cron_secret.encode())
    ):
        raise NotFoundError("Not found.")
    background_tasks.add_task(publisher.tick)
    return {"started": True}


@router.get("/public/social-images/{name}", include_in_schema=False)
async def read_image(name: str) -> Response:
    """A post's image, public so Facebook and Instagram can download it."""
    return Response(
        content=await images.read(name),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


router.include_router(admin_router)
