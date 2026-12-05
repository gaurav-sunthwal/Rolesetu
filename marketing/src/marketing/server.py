"""The reel server: what the admin panel's Marketing page talks to.

`uv run marketing serve` runs it. Every route needs an admin's Firebase
sign-in (see auth.py), except the health check and video links, which carry
their own short-lived signature because a <video> tag cannot send a header.
One worker makes reels in the background, one at a time.
"""

import asyncio
import contextlib
import hashlib
import hmac
import secrets
import time
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

from marketing.auth import Admin, FirebaseAuth, NotAllowedError
from marketing.config import Settings
from marketing.llm import LLM, GeminiLLM, LLMUnavailableError
from marketing.reel_jobs import OPEN, JobMode, ReelJob, VideoChannel
from marketing.reel_maker import (
    ReelMaker,
    Tools,
    available_channels,
    remove_job_files,
    uploads_dir,
    video_path,
)
from marketing.store import Store

_VIDEO_TYPES = {".mp4", ".mov", ".m4v", ".webm"}
_LINK_SECONDS = 2 * 3600
_PAGE_SIZE = 20


class _NoLLM:
    """Stands in when no Gemini key is set, so jobs fail with a clear message."""

    async def generate(self, *args: Any, **kwargs: Any) -> Any:
        raise LLMUnavailableError("Set LLM_API_KEY_1 on the server.")


class ApproveBody(BaseModel):
    caption: str | None = Field(default=None, max_length=2200)
    youtube_title: str | None = Field(default=None, max_length=100)
    youtube_description: str | None = Field(default=None, max_length=5000)
    x_post: str | None = Field(default=None, max_length=280)


def _sign(secret: bytes, job_id: str, expires: int) -> str:
    return hmac.new(secret, f"{job_id}:{expires}".encode(), hashlib.sha256).hexdigest()


def create_server(
    settings: Settings,
    store: Store,
    *,
    llm: LLM | None = None,
    tools: Tools | None = None,
    auth: FirebaseAuth | None = None,
    run_worker: bool = True,
    ai_wait_seconds: float = 60.0,
) -> FastAPI:
    if llm is None:
        try:
            llm = GeminiLLM(settings, store)
        except LLMUnavailableError:
            llm = _NoLLM()
    maker = ReelMaker(settings, store, llm, tools, ai_wait_seconds=ai_wait_seconds)
    auth = auth or FirebaseAuth(settings)
    secret = (settings.server_secret or secrets.token_hex(32)).encode()
    uploads_dir(settings).mkdir(parents=True, exist_ok=True)

    @contextlib.asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        worker = asyncio.create_task(maker.run_forever()) if run_worker else None
        yield
        if worker is not None:
            worker.cancel()

    app = FastAPI(title="Rolesetu reel server", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.state.maker = maker
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.admin_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=600,
    )

    @app.exception_handler(NotAllowedError)
    async def not_allowed(_: Request, exc: NotAllowedError) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=403)

    async def admin(request: Request) -> Admin:
        return await auth.admin(request.headers.get("authorization"))

    AdminDep = Annotated[Admin, Depends(admin)]

    def job_json(job: ReelJob) -> dict[str, Any]:
        data = job.model_dump(mode="json", exclude={"cancel_requested", "created_by"})
        video = video_path(settings, job)
        data["video_url"] = None
        if video is not None and video.exists():
            expires = int(time.time()) + _LINK_SECONDS
            data["video_url"] = (
                f"/api/studio/video/{job.id}?expires={expires}&sig={_sign(secret, job.id, expires)}"
            )
        return data

    def find(job_id: str) -> ReelJob:
        job = store.get_job(job_id)
        if job is None:
            raise HTTPException(404, "That reel no longer exists.")
        return job

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/studio/status")
    async def status(_: AdminDep) -> dict[str, Any]:
        ready = available_channels(settings, store)
        channels: list[VideoChannel] = ["instagram", "facebook", "youtube", "x"]
        return {
            "ai_ready": bool(settings.llm_keys),
            "studio_ready": (settings.studio_dir / "node_modules" / ".bin" / "remotion").exists(),
            "channels": [{"name": c, "ready": c in ready} for c in channels],
            "max_upload_mb": settings.max_upload_mb,
        }

    @app.get("/api/studio/jobs")
    async def jobs(_: AdminDep, before: str | None = None) -> dict[str, Any]:
        found = store.jobs(_PAGE_SIZE + 1, before)
        page = found[:_PAGE_SIZE]
        return {
            "items": [job_json(j) for j in page],
            "next": page[-1].created_at.isoformat() if len(found) > _PAGE_SIZE else None,
        }

    @app.get("/api/studio/jobs/{job_id}")
    async def one(job_id: str, _: AdminDep) -> dict[str, Any]:
        return job_json(find(job_id))

    @app.post("/api/studio/jobs", status_code=201)
    async def create(
        who: AdminDep,
        mode: Annotated[JobMode, Form()] = "new",
        idea: Annotated[str, Form(max_length=1000)] = "",
        channels: Annotated[str, Form()] = "",
        auto_post: Annotated[bool, Form()] = False,
        file: Annotated[UploadFile | None, File()] = None,
    ) -> dict[str, Any]:
        ready = available_channels(settings, store)
        chosen = [c for c in (p.strip() for p in channels.split(",")) if c]
        not_ready = [c for c in chosen if c not in ready]
        if not chosen:
            raise HTTPException(422, "Choose at least one place to post.")
        if not_ready:
            raise HTTPException(422, f"Not connected on the server: {', '.join(not_ready)}.")
        if mode == "repost" and file is None:
            raise HTTPException(422, "Upload the video you want to repost.")
        job = ReelJob(
            created_by=who.email,
            mode=mode,
            idea=idea.strip(),
            channels=[c for c in ready if c in chosen],
            auto_post=auto_post,
        )
        if file is not None:
            job.upload = await _save_upload(settings, file, job.id, repost=mode == "repost")
        job.reset_steps()
        store.save_job(job)
        maker.wake()
        return job_json(job)

    @app.post("/api/studio/jobs/{job_id}/approve")
    async def approve(job_id: str, body: ApproveBody, _: AdminDep) -> dict[str, Any]:
        job = find(job_id)
        retry = job.status == "failed" and job.video is not None
        if job.status != "review" and not retry:
            raise HTTPException(409, f"This reel is {job.status}; it cannot be posted now.")
        if body.youtube_title is not None and (
            "<" in body.youtube_title or ">" in body.youtube_title
        ):
            raise HTTPException(422, "YouTube titles cannot contain < or >.")
        for name in ("caption", "youtube_title", "youtube_description", "x_post"):
            value = getattr(body, name)
            if value is not None and value.strip():
                setattr(job, name, value.strip())
        job.status, job.error = "approved", None
        store.save_job(job)
        maker.wake()
        return job_json(job)

    @app.post("/api/studio/jobs/{job_id}/redo")
    async def redo(job_id: str, _: AdminDep) -> dict[str, Any]:
        job = find(job_id)
        if job.status in ("working", "approved", "posting", "queued"):
            raise HTTPException(409, "This reel is still in progress.")
        remove_job_files(settings, job)
        job.attempt += 1
        job.status, job.error, job.video = "queued", None, None
        job.results, job.cancel_requested = {}, False
        job.angle, job.script_summary = "", []
        job.reset_steps()
        store.save_job(job)
        maker.wake()
        return job_json(job)

    @app.post("/api/studio/jobs/{job_id}/cancel")
    async def cancel(job_id: str, _: AdminDep) -> dict[str, Any]:
        job = find(job_id)
        if job.status not in OPEN:
            raise HTTPException(409, f"This reel is already {job.status}.")
        if job.status == "working":
            # The worker stops at its next step.
            job.cancel_requested = True
        else:
            job.status = "cancelled"
            for step in job.steps:
                if step.state == "active":
                    step.state = "skipped"
        store.save_job(job)
        return job_json(job)

    @app.get("/api/studio/video/{job_id}")
    async def video(job_id: str, expires: int, sig: str) -> FileResponse:
        expected = _sign(secret, job_id, expires)
        if expires < time.time() or not hmac.compare_digest(expected, sig):
            raise HTTPException(403, "This video link has expired. Reload the page.")
        path = video_path(settings, find(job_id))
        if path is None or not path.exists():
            raise HTTPException(404, "The video is not ready.")
        return FileResponse(path, media_type="video/mp4")

    return app


async def _save_upload(settings: Settings, file: UploadFile, job_id: str, *, repost: bool) -> str:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in _VIDEO_TYPES:
        raise HTTPException(422, "Upload a video: .mp4, .mov or .webm.")
    if repost and suffix != ".mp4":
        raise HTTPException(422, "Instagram and YouTube need an .mp4 to repost as it is.")
    limit = settings.max_upload_mb * 1024 * 1024
    name = f"{job_id}{suffix}"
    target = uploads_dir(settings) / name
    size = 0
    with target.open("wb") as out:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                out.close()
                target.unlink(missing_ok=True)
                raise HTTPException(413, f"That video is over {settings.max_upload_mb} MB.")
            out.write(chunk)
    return name
