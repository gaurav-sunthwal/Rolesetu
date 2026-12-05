"""The local dashboard: watch the agent work, review drafts, start a run.

`uv run marketing web` serves it at http://127.0.0.1:8765. It listens on this
machine only and has no login, so two cheap guards stop other websites from
using it through your browser: the Host header must be local (no DNS
rebinding), and every write needs a custom header (a cross-site form cannot
send one).
"""

import asyncio
import contextlib
import logging
import re
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, Response
from pydantic import BaseModel

from marketing.config import CHANNELS, NEVER_AUTO, Settings
from marketing.payloads import LinkedInPayload, RedditPostPayload, RedditReplyPayload, VideoPayload
from marketing.publisher import CannotPublishError, finish_publish_now, start_publish_now
from marketing.review import Decision, Telegram, apply_decision
from marketing.runner import AlreadyRunningError, is_running, needs_today, single_run, tick
from marketing.store import Draft, Store

logger = logging.getLogger(__name__)
_PAGE = Path(__file__).parent / "static" / "index.html"
_MEDIA_NAME = re.compile(r"^[\w.-]+\.(mp4|png|jpg)$")
_LOCAL_HOSTS = {"127.0.0.1", "localhost"}
# Fields a person may edit before approving, per channel.
_EDITABLE: dict[str, tuple[type[BaseModel], tuple[str, ...]]] = {
    "instagram": (VideoPayload, ("caption",)),
    "facebook": (VideoPayload, ("caption",)),
    "youtube": (VideoPayload, ("title", "description")),
    "x": (VideoPayload, ("caption",)),
    "linkedin": (LinkedInPayload, ("text",)),
    "reddit_reply": (RedditReplyPayload, ("text",)),
    "reddit_post": (RedditPostPayload, ("title", "text")),
}


class DecisionBody(BaseModel):
    decision: Decision


class EditBody(BaseModel):
    fields: dict[str, str]


class RunBody(BaseModel):
    plan_now: bool = False


def _draft_json(draft: Draft, store: Store) -> dict[str, Any]:
    media: str | None = None
    for key in ("video_path", "image_path"):
        value = draft.payload.get(key)
        if value:
            media = Path(str(value)).name
    return {
        "id": draft.id,
        "day": draft.day,
        "channel": draft.channel,
        "status": draft.status,
        "pillar": draft.pillar,
        "hook": draft.hook,
        "payload": {k: v for k, v in draft.payload.items() if not k.endswith("_path")},
        "media": media,
        "scheduled_for": draft.scheduled_for.isoformat() if draft.scheduled_for else None,
        "external_url": draft.external_url,
        "error": draft.error,
        "note": draft.note,
        "created_at": draft.created_at.isoformat(),
        "posted_at": draft.posted_at.isoformat() if draft.posted_at else None,
        "editable": list(_EDITABLE[draft.channel][1]),
        "metrics": store.metrics_for(draft.id),
    }


def create_app(settings: Settings, store: Store) -> FastAPI:
    background: set[asyncio.Task[None]] = set()

    @contextlib.asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if not is_running(settings):
            store.close_abandoned_runs()
        yield
        for task in background:
            task.cancel()

    app = FastAPI(title="Rolesetu marketing", lifespan=lifespan, docs_url=None, redoc_url=None)

    @app.middleware("http")
    async def local_only(request: Request, call_next: Any) -> Response:
        host = (request.headers.get("host") or "").split(":")[0]
        if host not in _LOCAL_HOSTS:
            return Response("Local use only.", status_code=403)
        if request.method in ("POST", "PATCH") and request.headers.get("x-marketing") != "1":
            return Response("Missing the dashboard header.", status_code=403)
        response: Response = await call_next(request)
        return response

    @app.get("/", response_class=HTMLResponse)
    async def page() -> HTMLResponse:
        return HTMLResponse(_PAGE.read_text())

    @app.get("/api/overview")
    async def overview() -> dict[str, Any]:
        now = datetime.now(UTC)
        day = now.astimezone(settings.tz).date()
        return {
            "now": now.isoformat(),
            "timezone": settings.timezone,
            "plan_hour": settings.plan_hour,
            "running": is_running(settings),
            "telegram": bool(settings.telegram_chat_id),
            "ai_ready": bool(settings.llm_keys),
            "studio_ready": (settings.studio_dir / "node_modules" / ".bin" / "remotion").exists(),
            "needs": needs_today(settings, store, day),
            "channels": [
                {
                    "name": c,
                    "enabled": c in settings.channels,
                    "ready": settings.channel_ready(c),
                    "auto": c in settings.auto_approve,
                    "never_auto": c in NEVER_AUTO,
                    "slot": settings.slots.get(c),
                }
                for c in CHANNELS
            ],
            "waiting": len(store.with_status("pending_review")),
        }

    @app.get("/api/drafts")
    async def drafts(scope: Literal["review", "today", "recent"] = "today") -> list[dict[str, Any]]:
        if scope == "review":
            found = store.with_status("pending_review")
        elif scope == "today":
            found = store.drafts_for_day(datetime.now(UTC).astimezone(settings.tz).date())
        else:
            found = store.recent(30)
        return [_draft_json(d, store) for d in found]

    @app.post("/api/drafts/{draft_id}/decision")
    async def decide(draft_id: str, body: DecisionBody) -> dict[str, str]:
        return {"message": apply_decision(store, draft_id, body.decision, datetime.now(UTC))}

    @app.post("/api/drafts/{draft_id}/publish", status_code=202)
    async def publish(draft_id: str) -> dict[str, str]:
        """Posts one draft now. Answers at once; the card shows `publishing`, then the result."""
        now = datetime.now(UTC)
        try:
            draft = start_publish_now(settings, store, draft_id, now)
        except CannotPublishError as exc:
            raise HTTPException(409, str(exc)) from exc

        async def work() -> None:
            try:
                await finish_publish_now(settings, store, Telegram(settings, store), draft, now)
            except Exception:
                logger.exception("Posting %s from the dashboard crashed", draft_id)
                store.update(draft_id, status="failed", error="Crashed while posting. See logs.")

        task = asyncio.create_task(work())
        background.add(task)
        task.add_done_callback(background.discard)
        return {"message": "Posting now. Videos can take a few minutes."}

    @app.patch("/api/drafts/{draft_id}")
    async def edit(draft_id: str, body: EditBody) -> dict[str, Any]:
        draft = store.get(draft_id)
        if draft is None:
            raise HTTPException(404, "That draft no longer exists.")
        if draft.status != "pending_review":
            raise HTTPException(409, "Only drafts waiting for review can be edited.")
        model, allowed = _EDITABLE[draft.channel]
        unknown = set(body.fields) - set(allowed)
        if unknown:
            raise HTTPException(422, f"These cannot be edited: {', '.join(sorted(unknown))}")
        payload = model.model_validate({**draft.payload, **body.fields}).model_dump()
        store.update(draft_id, payload=payload, note="Edited by hand.")
        updated = store.get(draft_id)
        assert updated is not None
        return _draft_json(updated, store)

    @app.post("/api/run", status_code=202)
    async def run(body: RunBody) -> dict[str, str]:
        if is_running(settings):
            raise HTTPException(409, "A run is already in progress. Watch it below.")

        async def work() -> None:
            try:
                with single_run(settings):
                    await tick(settings, store, force_plan=body.plan_now, trigger="dashboard")
            except AlreadyRunningError:
                return
            except Exception:
                # Already recorded as the run's last step, which the page shows.
                logger.warning("Dashboard run failed", exc_info=True)

        task = asyncio.create_task(work())
        background.add(task)
        task.add_done_callback(background.discard)
        return {"message": "Run started."}

    @app.get("/api/runs")
    async def runs() -> list[dict[str, Any]]:
        return store.runs()

    @app.get("/api/runs/{run_id}/events")
    async def events(run_id: int, after: int = 0) -> list[dict[str, Any]]:
        return store.events(run_id, after)

    @app.get("/api/llm-calls")
    async def llm_calls() -> list[dict[str, Any]]:
        return store.llm_calls()

    @app.get("/media/{name}")
    async def media(name: str) -> FileResponse:
        if not _MEDIA_NAME.match(name):
            raise HTTPException(404)
        path = settings.data_dir / "media" / name
        if not path.is_file():
            raise HTTPException(404)
        return FileResponse(path)

    return app
