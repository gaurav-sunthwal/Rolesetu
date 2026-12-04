"""Local state in one SQLite file: drafts, their results, metrics, and small settings.

SQLite (not the product's Postgres) on purpose: this tool runs on one machine,
touches no user data, and must never write to the production database.
Calls are synchronous: a local file answers in microseconds, so async would
only add noise to a CLI.
"""

import json
import sqlite3
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal, cast

from marketing.config import Channel
from marketing.reel_jobs import ReelJob

Status = Literal[
    "pending_review",  # waiting for a person
    "approved",  # will publish at its slot
    "publishing",  # a publish call is in flight (or was cut off: never retried on its own)
    "posted",
    "failed",
    "rejected",  # a person said no; not replaced today
    "redo",  # a person asked for another version; the agent writes one
    "dropped",  # the critic found claims it could not back up
]
# Drafts that fill a channel's slot for the day (so the agent writes no more).
_FILLING: tuple[Status, ...] = ("pending_review", "approved", "publishing", "posted", "rejected")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS drafts (
    id TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    channel TEXT NOT NULL,
    status TEXT NOT NULL,
    pillar TEXT NOT NULL DEFAULT '',
    hook TEXT NOT NULL DEFAULT '',
    payload TEXT NOT NULL,
    scheduled_for TEXT,
    review_message_id TEXT,
    external_id TEXT,
    external_url TEXT,
    error TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    posted_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_drafts_day_channel ON drafts (day, channel);
CREATE INDEX IF NOT EXISTS ix_drafts_status_scheduled ON drafts (status, scheduled_for);
CREATE TABLE IF NOT EXISTS metrics (
    draft_id TEXT PRIMARY KEY REFERENCES drafts(id),
    fetched_at TEXT NOT NULL,
    views INTEGER,
    likes INTEGER,
    comments INTEGER,
    shares INTEGER,
    saves INTEGER
);
CREATE TABLE IF NOT EXISTS seen_threads (
    thread_id TEXT PRIMARY KEY,
    seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trigger TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    status TEXT NOT NULL DEFAULT 'running'
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL REFERENCES runs(id),
    at TEXT NOT NULL,
    step TEXT NOT NULL,
    message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_events_run ON events (run_id, id);
CREATE TABLE IF NOT EXISTS reel_jobs (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL,
    data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reel_jobs_status ON reel_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS reel_jobs_created ON reel_jobs (created_at);
CREATE TABLE IF NOT EXISTS llm_calls (
    at TEXT NOT NULL,
    prompt TEXT NOT NULL,
    model TEXT,
    input_tokens INTEGER,
    output_tokens INTEGER,
    duration_ms INTEGER NOT NULL,
    ok INTEGER NOT NULL,
    error TEXT
);
"""


@dataclass(frozen=True)
class Draft:
    id: str
    day: str
    channel: Channel
    status: Status
    pillar: str
    hook: str
    payload: dict[str, Any]
    scheduled_for: datetime | None
    review_message_id: str | None
    external_id: str | None
    external_url: str | None
    error: str | None
    attempts: int
    note: str
    created_at: datetime
    posted_at: datetime | None


@dataclass(frozen=True)
class Performance:
    draft: Draft
    views: int | None
    likes: int | None
    comments: int | None
    shares: int | None
    saves: int | None

    @property
    def engagement(self) -> int:
        """One number to rank posts on the same channel by. Saves and shares count most:
        they are what the platforms reward."""
        return (
            (self.likes or 0)
            + 2 * (self.comments or 0)
            + 3 * (self.shares or 0)
            + 3 * (self.saves or 0)
            + (self.views or 0) // 100
        )


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _dt(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _row_to_draft(row: sqlite3.Row) -> Draft:
    created = _dt(row["created_at"])
    assert created is not None
    return Draft(
        id=row["id"],
        day=row["day"],
        channel=cast(Channel, row["channel"]),
        status=cast(Status, row["status"]),
        pillar=row["pillar"],
        hook=row["hook"],
        payload=json.loads(row["payload"]),
        scheduled_for=_dt(row["scheduled_for"]),
        review_message_id=row["review_message_id"],
        external_id=row["external_id"],
        external_url=row["external_url"],
        error=row["error"],
        attempts=row["attempts"],
        note=row["note"],
        created_at=created,
        posted_at=_dt(row["posted_at"]),
    )


class Store:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.parent.chmod(0o700)
        # The dashboard serves requests on its event loop, not the thread that opened
        # the file; calls never overlap, so sharing the connection is safe.
        self._db = sqlite3.connect(path, isolation_level=None, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.executescript(_SCHEMA)

    def close(self) -> None:
        self._db.close()

    @contextmanager
    def transaction(self) -> Iterator[None]:
        self._db.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self._db.execute("ROLLBACK")
            raise
        self._db.execute("COMMIT")

    # --- drafts -----------------------------------------------------------

    def add_draft(
        self,
        *,
        day: date,
        channel: Channel,
        payload: dict[str, Any],
        status: Status,
        scheduled_for: datetime | None,
        pillar: str = "",
        hook: str = "",
        note: str = "",
    ) -> Draft:
        draft_id = uuid.uuid4().hex[:8]
        now = _now()
        self._db.execute(
            "INSERT INTO drafts (id, day, channel, status, pillar, hook, payload, scheduled_for,"
            " note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                draft_id,
                day.isoformat(),
                channel,
                status,
                pillar,
                hook,
                json.dumps(payload),
                scheduled_for.astimezone(UTC).isoformat() if scheduled_for else None,
                note,
                now,
                now,
            ),
        )
        draft = self.get(draft_id)
        assert draft is not None
        return draft

    def get(self, draft_id: str) -> Draft | None:
        row = self._db.execute("SELECT * FROM drafts WHERE id = ?", (draft_id,)).fetchone()
        return _row_to_draft(row) if row else None

    def update(self, draft_id: str, **fields: object) -> None:
        allowed = {
            "status",
            "scheduled_for",
            "review_message_id",
            "external_id",
            "external_url",
            "error",
            "attempts",
            "note",
            "posted_at",
            "payload",
        }
        unknown = set(fields) - allowed
        if unknown:
            raise ValueError(f"Cannot update {unknown}")
        values: dict[str, object] = {}
        for key, value in fields.items():
            if isinstance(value, datetime):
                values[key] = value.astimezone(UTC).isoformat()
            elif key == "payload":
                values[key] = json.dumps(value)
            else:
                values[key] = value
        values["updated_at"] = _now()
        assignments = ", ".join(f"{key} = ?" for key in values)
        self._db.execute(
            f"UPDATE drafts SET {assignments} WHERE id = ?", (*values.values(), draft_id)
        )

    def claim_for_publishing(self, draft_id: str) -> bool:
        """Moves an approved draft to `publishing`. False if something else already did."""
        cursor = self._db.execute(
            "UPDATE drafts SET status = 'publishing', updated_at = ? "
            "WHERE id = ? AND status = 'approved'",
            (_now(), draft_id),
        )
        return cursor.rowcount == 1

    def drafts_for_day(self, day: date, channel: Channel | None = None) -> list[Draft]:
        query = "SELECT * FROM drafts WHERE day = ?"
        params: list[object] = [day.isoformat()]
        if channel:
            query += " AND channel = ?"
            params.append(channel)
        rows = self._db.execute(query + " ORDER BY created_at", params).fetchall()
        return [_row_to_draft(r) for r in rows]

    def filled_count(self, day: date, channel: Channel) -> int:
        return sum(1 for d in self.drafts_for_day(day, channel) if d.status in _FILLING)

    def drafts_written(self, day: date, channel: Channel) -> int:
        return len(self.drafts_for_day(day, channel))

    def due(self, now: datetime) -> list[Draft]:
        rows = self._db.execute(
            "SELECT * FROM drafts WHERE status = 'approved' AND (scheduled_for IS NULL OR"
            " scheduled_for <= ?) ORDER BY scheduled_for",
            (now.astimezone(UTC).isoformat(),),
        ).fetchall()
        return [_row_to_draft(r) for r in rows]

    def with_status(self, *statuses: Status) -> list[Draft]:
        marks = ", ".join("?" for _ in statuses)
        rows = self._db.execute(
            f"SELECT * FROM drafts WHERE status IN ({marks}) ORDER BY created_at", statuses
        ).fetchall()
        return [_row_to_draft(r) for r in rows]

    def recent(self, days: int, now: datetime | None = None) -> list[Draft]:
        since = ((now or datetime.now(UTC)) - timedelta(days=days)).isoformat()
        rows = self._db.execute(
            "SELECT * FROM drafts WHERE created_at >= ? ORDER BY created_at DESC", (since,)
        ).fetchall()
        return [_row_to_draft(r) for r in rows]

    # --- metrics ----------------------------------------------------------

    def save_metrics(
        self,
        draft_id: str,
        *,
        views: int | None = None,
        likes: int | None = None,
        comments: int | None = None,
        shares: int | None = None,
        saves: int | None = None,
    ) -> None:
        self._db.execute(
            "INSERT INTO metrics (draft_id, fetched_at, views, likes, comments, shares, saves)"
            " VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (draft_id) DO UPDATE SET"
            " fetched_at = excluded.fetched_at, views = excluded.views,"
            " likes = excluded.likes, comments = excluded.comments,"
            " shares = excluded.shares, saves = excluded.saves",
            (draft_id, _now(), views, likes, comments, shares, saves),
        )

    def metrics_fetched_at(self, draft_id: str) -> datetime | None:
        row = self._db.execute(
            "SELECT fetched_at FROM metrics WHERE draft_id = ?", (draft_id,)
        ).fetchone()
        return _dt(row["fetched_at"]) if row else None

    def performance(self, days: int) -> list[Performance]:
        since = (datetime.now(UTC) - timedelta(days=days)).isoformat()
        rows = self._db.execute(
            "SELECT d.*, m.views AS m_views, m.likes AS m_likes, m.comments AS m_comments,"
            " m.shares AS m_shares, m.saves AS m_saves FROM drafts d JOIN metrics m"
            " ON m.draft_id = d.id WHERE d.status = 'posted' AND d.posted_at >= ?",
            (since,),
        ).fetchall()
        return [
            Performance(
                draft=_row_to_draft(r),
                views=r["m_views"],
                likes=r["m_likes"],
                comments=r["m_comments"],
                shares=r["m_shares"],
                saves=r["m_saves"],
            )
            for r in rows
        ]

    # --- reddit threads already looked at -----------------------------------

    def unseen_threads(self, thread_ids: list[str]) -> list[str]:
        if not thread_ids:
            return []
        marks = ", ".join("?" for _ in thread_ids)
        seen = {
            r["thread_id"]
            for r in self._db.execute(
                f"SELECT thread_id FROM seen_threads WHERE thread_id IN ({marks})", thread_ids
            )
        }
        return [t for t in thread_ids if t not in seen]

    def mark_threads_seen(self, thread_ids: list[str]) -> None:
        now = _now()
        self._db.executemany(
            "INSERT OR IGNORE INTO seen_threads (thread_id, seen_at) VALUES (?, ?)",
            [(t, now) for t in thread_ids],
        )

    # --- small settings -------------------------------------------------------

    def get_value(self, key: str) -> str | None:
        row = self._db.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
        return str(row["value"]) if row else None

    def set_value(self, key: str, value: str) -> None:
        self._db.execute(
            "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET"
            " value = excluded.value",
            (key, value),
        )

    # --- AI call log ------------------------------------------------------------

    def log_llm_call(
        self,
        *,
        prompt: str,
        model: str | None,
        input_tokens: int | None,
        output_tokens: int | None,
        duration_ms: int,
        ok: bool,
        error: str | None = None,
    ) -> None:
        self._db.execute(
            "INSERT INTO llm_calls (at, prompt, model, input_tokens, output_tokens, duration_ms,"
            " ok, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (_now(), prompt, model, input_tokens, output_tokens, duration_ms, int(ok), error),
        )

    def llm_calls(self, limit: int = 50) -> list[dict[str, Any]]:
        rows = self._db.execute(
            "SELECT * FROM llm_calls ORDER BY at DESC LIMIT ?", (limit,)
        ).fetchall()
        return [dict(r) for r in rows]

    # --- runs and their steps, for the web dashboard ---------------------------

    def start_run(self, trigger: str) -> int:
        cursor = self._db.execute(
            "INSERT INTO runs (trigger, started_at) VALUES (?, ?)", (trigger, _now())
        )
        assert cursor.lastrowid is not None
        return cursor.lastrowid

    def finish_run(self, run_id: int, status: Literal["done", "failed"]) -> None:
        self._db.execute(
            "UPDATE runs SET finished_at = ?, status = ? WHERE id = ?", (_now(), status, run_id)
        )

    def add_event(self, run_id: int, step: str, message: str) -> None:
        self._db.execute(
            "INSERT INTO events (run_id, at, step, message) VALUES (?, ?, ?, ?)",
            (run_id, _now(), step, message),
        )

    def runs(self, limit: int = 20) -> list[dict[str, Any]]:
        rows = self._db.execute(
            "SELECT r.*, (SELECT COUNT(*) FROM events e WHERE e.run_id = r.id) AS events"
            " FROM runs r ORDER BY r.id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

    def events(self, run_id: int, after_id: int = 0) -> list[dict[str, Any]]:
        rows = self._db.execute(
            "SELECT * FROM events WHERE run_id = ? AND id > ? ORDER BY id", (run_id, after_id)
        ).fetchall()
        return [dict(r) for r in rows]

    def close_abandoned_runs(self) -> None:
        """A run still 'running' with no live process was cut off (laptop slept, crash)."""
        self._db.execute(
            "UPDATE runs SET status = 'failed', finished_at = ? WHERE status = 'running'",
            (_now(),),
        )

    # --- reels made from the admin panel -----------------------------------------

    def save_job(self, job: ReelJob) -> None:
        self._db.execute(
            "INSERT INTO reel_jobs (id, created_at, status, data) VALUES (?, ?, ?, ?)"
            " ON CONFLICT (id) DO UPDATE SET status = excluded.status, data = excluded.data",
            (job.id, job.created_at.isoformat(), job.status, job.model_dump_json()),
        )

    def get_job(self, job_id: str) -> ReelJob | None:
        row = self._db.execute("SELECT data FROM reel_jobs WHERE id = ?", (job_id,)).fetchone()
        return ReelJob.model_validate_json(row["data"]) if row else None

    def jobs(self, limit: int, before: str | None = None) -> list[ReelJob]:
        """Newest first. `before` is the created_at of the last job already shown."""
        rows = self._db.execute(
            "SELECT data FROM reel_jobs WHERE (? IS NULL OR created_at < ?)"
            " ORDER BY created_at DESC LIMIT ?",
            (before, before, limit),
        ).fetchall()
        return [ReelJob.model_validate_json(r["data"]) for r in rows]

    def next_job(self, *statuses: str) -> ReelJob | None:
        """The oldest job in one of `statuses`."""
        marks = ", ".join("?" for _ in statuses)
        row = self._db.execute(
            f"SELECT data FROM reel_jobs WHERE status IN ({marks}) ORDER BY created_at LIMIT 1",
            statuses,
        ).fetchone()
        return ReelJob.model_validate_json(row["data"]) if row else None

    def metrics_for(self, draft_id: str) -> dict[str, Any] | None:
        row = self._db.execute("SELECT * FROM metrics WHERE draft_id = ?", (draft_id,)).fetchone()
        return dict(row) if row else None
