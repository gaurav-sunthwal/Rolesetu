"""`uv run marketing <command>`. Start with `doctor`, then `tick --plan-now`."""

import argparse
import asyncio
import json
import logging
import os
import plistlib
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

from marketing.channels import x, youtube
from marketing.channels.http import make_client
from marketing.config import CHANNELS, ROOT, get_settings
from marketing.manual import ManualPostError, VideoTexts, add_video
from marketing.media import render
from marketing.publisher import CannotPublishError, publish_now
from marketing.review import Decision, Telegram, apply_decision, describe, media_of, status_text
from marketing.runner import AlreadyRunningError, single_run, tick
from marketing.schemas import Beat, Item, ShortScript
from marketing.store import Store

_LAUNCHD_LABEL = "app.rolesetu.marketing"


def _store() -> Store:
    return Store(get_settings().db_path)


def cmd_doctor(_: argparse.Namespace) -> None:
    settings = get_settings()
    store = _store()
    print("AI:        ", "ready" if settings.llm_keys else "MISSING (LLM_API_KEY_1)")
    print("Telegram:  ", "ready" if settings.telegram_chat_id else "not set (use `review`)")
    studio = (settings.studio_dir / "node_modules" / ".bin" / "remotion").exists()
    print("Studio:    ", "ready" if studio else "run `pnpm install` in marketing/studio")
    for channel in CHANNELS:
        ready = settings.channel_ready(channel)
        if channel == "youtube" and ready and not store.get_value(youtube.REFRESH_TOKEN_KEY):
            state = "keys set, run `connect-youtube`"
        elif channel == "x" and ready and not store.get_value(x.REFRESH_TOKEN_KEY):
            state = "keys set, run `connect-x`"
        else:
            state = "ready" if ready else "not connected (drafts only)"
        if channel == "reddit_reply" and not ready:
            state = "not connected (skipped: needs the login to find threads)"
        auto = " · auto-approve" if channel in settings.auto_approve else ""
        print(f"{channel:<11}", state + auto)


def cmd_tick(args: argparse.Namespace) -> None:
    settings = get_settings()
    store = _store()
    try:
        with single_run(settings):
            report = asyncio.run(
                tick(settings, store, force_plan=args.plan_now, trigger=args.trigger)
            )
    except AlreadyRunningError as exc:
        print(exc)
        return
    print("\n".join(report) or "Nothing was due.")


def cmd_status(_: argparse.Namespace) -> None:
    settings = get_settings()
    print(status_text(_store(), settings, datetime.now(UTC)))


def cmd_review(_: argparse.Namespace) -> None:
    settings = get_settings()
    store = _store()
    pending = store.with_status("pending_review")
    if not pending:
        print("Nothing waiting for review.")
        return
    choices: dict[str, Decision] = {"a": "approve", "r": "reject", "g": "redo"}
    for draft in pending:
        print("\n" + "=" * 70 + "\n" + describe(draft, settings))
        media = media_of(draft)
        if media is not None and media[1].exists():
            print(f"\nMedia: {media[1]}")
            if sys.platform == "darwin":
                subprocess.run(["open", str(media[1])], check=False)
        answer = ""
        while answer not in ("a", "r", "g", "s"):
            answer = input("[a]pprove, [r]eject, another version [g], [s]kip: ").strip().lower()
        if answer != "s":
            print(apply_decision(store, draft.id, choices[answer], datetime.now(UTC)))


def cmd_add_video(args: argparse.Namespace) -> None:
    fields: dict[str, object] = {}
    if args.from_json:
        fields = json.loads(Path(args.from_json).read_text())
    tags = args.tags.split(",") if args.tags else fields.get("tags", [])
    texts = VideoTexts(
        instagram_caption=args.instagram_caption or str(fields.get("instagram_caption", "")),
        youtube_title=args.youtube_title or str(fields.get("youtube_title", "")),
        youtube_description=args.youtube_description or str(fields.get("youtube_description", "")),
        tags=tuple(str(t) for t in tags) if isinstance(tags, list) else (),
    )
    try:
        drafts = add_video(
            get_settings(),
            _store(),
            Path(args.video),
            texts,
            datetime.now(UTC),
            replace=args.replace,
            allow_repost=args.allow_repost,
        )
    except ManualPostError as exc:
        sys.exit(str(exc))
    for draft in drafts:
        print(f"{draft.channel}: draft {draft.id} waiting for review")
    print("Post with `uv run marketing post <id>` or the dashboard's Post now button.")


def cmd_post(args: argparse.Namespace) -> None:
    settings = get_settings()
    store = _store()
    failed = False
    for draft_id in args.draft_ids:
        try:
            ended = asyncio.run(
                publish_now(
                    settings,
                    store,
                    Telegram(settings, store),
                    draft_id,
                    datetime.now(UTC),
                    emit=lambda _, message: print(message),
                )
            )
        except CannotPublishError as exc:
            print(f"{draft_id}: not posted. {exc}")
            failed = True
            continue
        if ended.status == "posted":
            print(f"{draft_id}: POSTED {ended.external_url or ended.external_id}")
            if ended.note:
                print(f"  note: {ended.note}")
        else:
            print(f"{draft_id}: {ended.status.upper()} {ended.error or ''}".rstrip())
            failed = True
    if failed:
        sys.exit(1)


def cmd_connect_youtube(_: argparse.Namespace) -> None:
    refresh = youtube.connect(get_settings())
    _store().set_value(youtube.REFRESH_TOKEN_KEY, refresh)
    print("YouTube connected.")


def cmd_connect_x(_: argparse.Namespace) -> None:
    refresh = x.connect(get_settings())
    _store().set_value(x.REFRESH_TOKEN_KEY, refresh)
    print("X connected.")


def cmd_telegram_chat_id(_: argparse.Namespace) -> None:
    settings = get_settings()
    if not settings.telegram_bot_token:
        sys.exit("Set TELEGRAM_BOT_TOKEN first, then send your bot any message.")

    async def find() -> None:
        async with make_client() as client:
            url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/getUpdates"
            updates = (await client.get(url)).json().get("result", [])
        chats = {
            str(u["message"]["chat"]["id"]): u["message"]["chat"].get("first_name", "")
            for u in updates
            if "message" in u
        }
        if not chats:
            print("No messages yet. Send your bot any message, then run this again.")
        for chat_id, name in chats.items():
            print(f"TELEGRAM_CHAT_ID={chat_id}   ({name})")

    asyncio.run(find())


def cmd_sample_video(_: argparse.Namespace) -> None:
    """Renders a fixed script, to check the voice and the studio without any AI call."""
    script = ShortScript(
        hook_on_screen="50 applications. *Zero* replies?",
        hook_voice="Fifty applications and zero replies? Here is what is probably going wrong.",
        beats=[
            Beat(
                on_screen="Your resume misses the job's *words*",
                voice="Recruiters and keyword filters look for the job's own words.",
                visual="checklist",
                items=[
                    Item(label="React", state="strong"),
                    Item(label="TypeScript", state="strong"),
                    Item(label="GraphQL", state="partial"),
                    Item(label="AWS", state="missing"),
                ],
            ),
            Beat(
                on_screen="See your fit *before* you apply",
                voice="So check every skill the job asks for, before you spend an hour applying.",
                visual="score",
                number=72,
                items=[
                    Item(label="React", state="strong"),
                    Item(label="Node.js", state="partial"),
                    Item(label="AWS", state="missing"),
                ],
            ),
            Beat(
                on_screen="Stop typing the *same form*",
                voice="And stop typing the same details into every application form.",
                visual="form",
                items=[Item(label="Name"), Item(label="Email"), Item(label="Notice period")],
            ),
        ],
        cta_on_screen="Free Chrome extension",
        cta_voice="Rolesetu does all of this for free. Link in bio.",
        instagram_caption="",
        hashtags=["jobsearch"],
        youtube_title="sample",
        youtube_description="",
        x_post="",
    )
    settings = get_settings()
    out = asyncio.run(render.render_short(settings, script, "sample"))
    print(f"Rendered: {out}")
    if sys.platform == "darwin":
        subprocess.run(["open", str(out)], check=False)


def cmd_render_reel(args: argparse.Namespace) -> None:
    """Renders a hand-written reel from marketing/reels/<name>/reel.json."""
    from marketing.media.reel import render_reel

    path = Path(args.script).resolve()
    out = asyncio.run(render_reel(get_settings(), path))
    print(f"Rendered: {out}")


def cmd_install_schedule(_: argparse.Namespace) -> None:
    """Runs `tick` every hour on this Mac with launchd (catches up after sleep)."""
    if sys.platform != "darwin":
        sys.exit("This sets up macOS launchd. On Linux, add `uv run marketing tick` to cron.")
    uv = shutil.which("uv")
    if not uv:
        sys.exit("uv is not on PATH.")
    logs = get_settings().data_dir / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    plist_path = Path.home() / "Library" / "LaunchAgents" / f"{_LAUNCHD_LABEL}.plist"
    plist = {
        "Label": _LAUNCHD_LABEL,
        "ProgramArguments": [
            uv,
            "run",
            "--project",
            str(ROOT),
            "marketing",
            "tick",
            "--trigger",
            "schedule",
        ],
        "WorkingDirectory": str(ROOT),
        "StartInterval": 3600,
        "RunAtLoad": True,
        "StandardOutPath": str(logs / "tick.log"),
        "StandardErrorPath": str(logs / "tick.log"),
        "EnvironmentVariables": {"PATH": os.environ.get("PATH", "/usr/bin:/bin")},
    }
    plist_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["launchctl", "unload", str(plist_path)], check=False, capture_output=True)
    plist_path.write_bytes(plistlib.dumps(plist))
    subprocess.run(["launchctl", "load", str(plist_path)], check=True)
    print(f"Scheduled hourly. Logs: {logs / 'tick.log'}\nStop with: uv run marketing unschedule")


def cmd_unschedule(_: argparse.Namespace) -> None:
    plist_path = Path.home() / "Library" / "LaunchAgents" / f"{_LAUNCHD_LABEL}.plist"
    subprocess.run(["launchctl", "unload", str(plist_path)], check=False)
    plist_path.unlink(missing_ok=True)
    print("Hourly runs stopped.")


def cmd_web(args: argparse.Namespace) -> None:
    import uvicorn

    from marketing.web import create_app

    settings = get_settings()
    url = f"http://127.0.0.1:{args.port}"
    print(f"Dashboard: {url}  (Ctrl+C to stop)")
    if not args.no_browser and sys.platform == "darwin":
        subprocess.Popen(["open", url])
    uvicorn.run(
        create_app(settings, _store()), host="127.0.0.1", port=args.port, log_level="warning"
    )


def cmd_backup(_: argparse.Namespace) -> None:
    """Copies the database (sign-ins, drafts, reels) to R2 under marketing/backups/."""
    import sqlite3
    import tempfile

    from marketing.channels import storage

    settings = get_settings()
    r2 = (settings.r2_account_id, settings.r2_access_key_id, settings.r2_secret_access_key)
    if not all(r2) or not settings.r2_bucket:
        sys.exit("Backups go to R2: fill the R2_* settings first.")
    with tempfile.TemporaryDirectory() as folder:
        copy = Path(folder) / "marketing.db"
        # SQLite's backup API copies a consistent snapshot even while the server writes.
        with sqlite3.connect(settings.db_path) as source, sqlite3.connect(copy) as target:
            source.backup(target)
        day = datetime.now(UTC).strftime("%Y-%m-%d")
        asyncio.run(storage.upload_for_link(settings, copy, f"marketing/backups/{day}.db"))
    print(f"Backed up to R2: marketing/backups/{day}.db")


def cmd_serve(args: argparse.Namespace) -> None:
    import uvicorn

    from marketing.server import create_server

    settings = get_settings()
    print(f"Reel server: http://{args.host}:{args.port}  (Ctrl+C to stop)")
    uvicorn.run(
        create_server(settings, _store()),
        host=args.host,
        port=args.port,
        log_level="warning",
        proxy_headers=True,
    )


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    # httpx logs every URL, and Telegram's has the bot token in it.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser(prog="marketing", description=__doc__)
    commands = parser.add_subparsers(required=True)
    for name, func, help_text in [
        ("doctor", cmd_doctor, "Show which channels are connected"),
        ("status", cmd_status, "Show today's drafts and posts"),
        ("review", cmd_review, "Approve or reject drafts in the terminal"),
        ("connect-youtube", cmd_connect_youtube, "Sign in to YouTube once"),
        ("connect-x", cmd_connect_x, "Sign in to X once"),
        ("telegram-chat-id", cmd_telegram_chat_id, "Find your TELEGRAM_CHAT_ID"),
        ("sample-video", cmd_sample_video, "Render a fixed sample Short (no AI)"),
        ("install-schedule", cmd_install_schedule, "Run `tick` every hour on this Mac"),
        ("unschedule", cmd_unschedule, "Stop the hourly runs"),
    ]:
        commands.add_parser(name, help=help_text).set_defaults(func=func)
    tick_parser = commands.add_parser("tick", help="Do everything that is due (run hourly)")
    tick_parser.add_argument(
        "--plan-now", action="store_true", help="Write today's drafts even before the plan hour"
    )
    tick_parser.add_argument("--trigger", default="manual", help=argparse.SUPPRESS)
    tick_parser.set_defaults(func=cmd_tick)
    reel_parser = commands.add_parser("render-reel", help="Render a hand-written reel.json")
    reel_parser.add_argument("script", help="Path to reels/<name>/reel.json")
    reel_parser.set_defaults(func=cmd_render_reel)
    add_parser = commands.add_parser(
        "add-video", help="Queue an existing mp4 for Instagram and/or YouTube"
    )
    add_parser.add_argument("video", help="Path to the .mp4 (copied into data/media)")
    add_parser.add_argument("--instagram-caption", help="Caption with hashtags; makes an IG draft")
    add_parser.add_argument("--youtube-title", help="Title (max 100 chars); makes a YouTube draft")
    add_parser.add_argument("--youtube-description", help="YouTube description")
    add_parser.add_argument("--tags", help="Comma-separated YouTube tags, no #")
    add_parser.add_argument(
        "--from-json",
        help="JSON file with instagram_caption, youtube_title, youtube_description, tags",
    )
    add_parser.add_argument(
        "--replace", action="store_true", help="Reject drafts already queued with this video"
    )
    add_parser.add_argument(
        "--allow-repost", action="store_true", help="Allow a video already posted on a channel"
    )
    add_parser.set_defaults(func=cmd_add_video)
    post_parser = commands.add_parser("post", help="Post drafts right now (goes public)")
    post_parser.add_argument("draft_ids", nargs="+", help="Draft ids from `status` or add-video")
    post_parser.set_defaults(func=cmd_post)
    web_parser = commands.add_parser("web", help="Open the live dashboard in your browser")
    web_parser.add_argument("--port", type=int, default=8765)
    web_parser.add_argument("--no-browser", action="store_true")
    web_parser.set_defaults(func=cmd_web)
    commands.add_parser("backup", help="Copy the database to R2").set_defaults(func=cmd_backup)
    serve_parser = commands.add_parser(
        "serve", help="Run the reel server the admin panel's Marketing page uses"
    )
    serve_parser.add_argument("--host", default="127.0.0.1")
    serve_parser.add_argument("--port", type=int, default=8770)
    serve_parser.set_defaults(func=cmd_serve)
    args = parser.parse_args()
    args.func(args)
