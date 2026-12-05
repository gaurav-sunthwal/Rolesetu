"""Approving drafts from a phone, through a Telegram bot.

Each draft arrives as a message (with its video or image) and three buttons:
Approve, Reject, Another version. Only the owner's chat is listened to.
Without Telegram, the same three choices are offered by `marketing review`.
"""

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from marketing.channels.http import make_client, send
from marketing.config import Settings
from marketing.payloads import LinkedInPayload, RedditPostPayload, RedditReplyPayload, VideoPayload
from marketing.store import Draft, Store

logger = logging.getLogger(__name__)
PLATFORM = "Telegram"
_OFFSET_KEY = "telegram_offset"
Decision = Literal["approve", "reject", "redo"]
_CODES: dict[str, Decision] = {"a": "approve", "r": "reject", "g": "redo"}
_LABELS = {
    "instagram": "Instagram Reel",
    "facebook": "Facebook video",
    "youtube": "YouTube Short",
    "x": "X post",
    "linkedin": "LinkedIn post",
    "reddit_reply": "Reddit reply",
    "reddit_post": "Reddit post",
}
_MESSAGE_LIMIT = 4000


def describe(draft: Draft, settings: Settings) -> str:
    """The draft as a person reads it before deciding."""
    label = _LABELS[draft.channel]
    when = (
        draft.scheduled_for.astimezone(settings.tz).strftime("%a %d %b, %H:%M")
        if draft.scheduled_for
        else "as soon as approved"
    )
    head = f"{label} · {draft.id}\nGoes out: {when}\nPillar: {draft.pillar or '-'}"
    if not settings.channel_ready(draft.channel):
        head += "\n⚠️ Not connected: approving will not post it. Copy it and post by hand."
    if draft.channel in ("instagram", "facebook", "youtube", "x"):
        video = VideoPayload.model_validate(draft.payload)
        if draft.channel == "youtube":
            body = f"Title: {video.title}\n\n{video.description}"
        else:
            body = video.caption
        body += f"\n\nScript:\n{video.script}"
    elif draft.channel == "linkedin":
        body = LinkedInPayload.model_validate(draft.payload).text
    elif draft.channel == "reddit_reply":
        reply = RedditReplyPayload.model_validate(draft.payload)
        body = f"r/{reply.subreddit}: {reply.thread_title}\n{reply.permalink}\n\n{reply.text}"
    else:
        post = RedditPostPayload.model_validate(draft.payload)
        body = f"r/{post.subreddit}\nTitle: {post.title}\n\n{post.text}"
    if draft.note:
        body += f"\n\nNote: {draft.note}"
    text = f"{head}\n\n{body}"
    return text if len(text) <= _MESSAGE_LIMIT else text[: _MESSAGE_LIMIT - 1] + "…"


def media_of(draft: Draft) -> tuple[Literal["video", "photo"], Path] | None:
    if draft.channel in ("instagram", "facebook", "youtube", "x"):
        return "video", Path(VideoPayload.model_validate(draft.payload).video_path)
    if draft.channel == "linkedin":
        image = LinkedInPayload.model_validate(draft.payload).image_path
        return ("photo", Path(image)) if image else None
    return None


def apply_decision(store: Store, draft_id: str, decision: Decision, now: datetime) -> str:
    """Records a decision and returns a short line confirming it."""
    draft = store.get(draft_id)
    if draft is None:
        return "That draft no longer exists."
    if draft.status != "pending_review":
        return f"Already {draft.status.replace('_', ' ')}."
    if decision == "approve":
        store.update(draft_id, status="approved")
        if draft.scheduled_for and draft.scheduled_for > now:
            return "Approved. It goes out at its time."
        return "Approved. It goes out within the hour."
    if decision == "reject":
        store.update(draft_id, status="rejected")
        return "Rejected. Nothing else goes to that channel today."
    store.update(draft_id, status="redo")
    return "Another version is being written."


class Telegram:
    def __init__(self, settings: Settings, store: Store) -> None:
        self._settings = settings
        self._store = store

    @property
    def enabled(self) -> bool:
        return bool(self._settings.telegram_bot_token and self._settings.telegram_chat_id)

    def _url(self, method: str) -> str:
        return f"https://api.telegram.org/bot{self._settings.telegram_bot_token}/{method}"

    async def _call(
        self, method: str, *, files: dict[str, Any] | None = None, **fields: Any
    ) -> dict[str, Any]:
        async with make_client() as client:
            if files:
                data = {
                    k: json.dumps(v) if isinstance(v, dict) else str(v) for k, v in fields.items()
                }
                answer = await send(
                    client, PLATFORM, "POST", self._url(method), data=data, files=files
                )
            else:
                answer = await send(client, PLATFORM, "POST", self._url(method), json=fields)
        body: dict[str, Any] = answer.json()
        return body

    async def notify(self, text: str) -> None:
        if not self.enabled:
            logger.info("%s", text)
            return
        try:
            await self._call(
                "sendMessage",
                chat_id=self._settings.telegram_chat_id,
                text=text[:_MESSAGE_LIMIT],
                disable_web_page_preview=True,
            )
        except Exception:
            logger.warning("Could not send a Telegram message", exc_info=True)

    async def send_for_review(self, draft: Draft) -> None:
        chat = self._settings.telegram_chat_id
        media = media_of(draft)
        if media is not None and media[1].exists():
            kind, path = media
            method = "sendVideo" if kind == "video" else "sendPhoto"
            with path.open("rb") as handle:
                await self._call(
                    method,
                    files={kind: (path.name, handle)},
                    chat_id=chat,
                    supports_streaming="true",
                )
        keyboard = {
            "inline_keyboard": [
                [
                    {"text": "✅ Approve", "callback_data": f"a:{draft.id}"},
                    {"text": "❌ Reject", "callback_data": f"r:{draft.id}"},
                    {"text": "🔁 Another", "callback_data": f"g:{draft.id}"},
                ]
            ]
        }
        sent = await self._call(
            "sendMessage",
            chat_id=chat,
            text=describe(draft, self._settings),
            reply_markup=keyboard,
            disable_web_page_preview=True,
        )
        message_id = sent.get("result", {}).get("message_id")
        if message_id is not None:
            self._store.update(draft.id, review_message_id=str(message_id))

    async def collect_decisions(self, now: datetime) -> int:
        """Reads button presses since last time and applies them. Returns how many."""
        if not self.enabled:
            return 0
        offset = int(self._store.get_value(_OFFSET_KEY) or "0")
        updates = await self._call(
            "getUpdates", offset=offset, timeout=0, allowed_updates=["callback_query", "message"]
        )
        applied = 0
        for update in updates.get("result", []):
            self._store.set_value(_OFFSET_KEY, str(int(update["update_id"]) + 1))
            query = update.get("callback_query")
            if query:
                applied += await self._handle_button(query, now)
                continue
            message = update.get("message") or {}
            if str(message.get("chat", {}).get("id")) != self._settings.telegram_chat_id:
                continue
            if (message.get("text") or "").strip() == "/status":
                await self.notify(status_text(self._store, self._settings, now))
        return applied

    async def _handle_button(self, query: dict[str, Any], now: datetime) -> int:
        chat_id = str(query.get("message", {}).get("chat", {}).get("id", ""))
        code, _, draft_id = str(query.get("data", "")).partition(":")
        if chat_id != self._settings.telegram_chat_id or code not in _CODES:
            await self._call("answerCallbackQuery", callback_query_id=query["id"])
            return 0
        reply = apply_decision(self._store, draft_id, _CODES[code], now)
        await self._call("answerCallbackQuery", callback_query_id=query["id"], text=reply)
        message_id = query.get("message", {}).get("message_id")
        if message_id is not None:
            await self._call(
                "editMessageReplyMarkup",
                chat_id=chat_id,
                message_id=message_id,
                reply_markup={"inline_keyboard": [[{"text": reply, "callback_data": "x:done"}]]},
            )
        return 1


def status_text(store: Store, settings: Settings, now: datetime) -> str:
    day = now.astimezone(settings.tz).date()
    drafts = store.drafts_for_day(day)
    if not drafts:
        return "Nothing planned yet today."
    lines = [f"Today ({day.isoformat()}):"]
    for d in drafts:
        line = f"• {_LABELS[d.channel]} {d.id}: {d.status.replace('_', ' ')}"
        if d.external_url:
            line += f" {d.external_url}"
        lines.append(line)
    return "\n".join(lines)
