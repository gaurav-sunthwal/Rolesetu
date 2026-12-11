"""Every resume sent to the ATS checker, kept in R2 with a row saying how it went,
for the admin's ATS uploads page. Saved after the answer has gone out, so a slow
or failing upload never slows or breaks a check; each step is retried with backoff,
so a passing R2 or database hiccup doesn't lose the copy."""

import asyncio
import logging
import uuid

from tenacity import retry, stop_after_attempt, wait_exponential

from backend.core import storage
from backend.db.session import get_sessionmaker
from backend.modules.ats_check.models import AtsUpload

logger = logging.getLogger(__name__)

CONTENT_TYPES = {"pdf": "application/pdf", "text": "text/plain; charset=utf-8"}
_EXTENSIONS = {"pdf": "pdf", "text": "txt"}

# Saves that outlive their request; held here so they aren't garbage-collected mid-save.
_saving: set[asyncio.Task[None]] = set()


# Up to about half a minute in all: long enough to ride out a blip, short enough
# that a restart rarely lands in the middle.
_retried = retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=1, max=10))


@_retried
async def _put(key: str, data: bytes, kind: str) -> None:
    await storage.put_file(key, data, content_type=CONTENT_TYPES[kind])


@_retried
async def _save_row(values: dict[str, object]) -> None:
    # A fresh row each attempt: one from a failed session can't be added again.
    async with get_sessionmaker()() as session:
        session.add(AtsUpload(**values))
        await session.commit()


async def keep(
    *,
    data: bytes,
    kind: str,
    outcome: str,
    client_hash: str,
    user_id: uuid.UUID | None,
    score: int | None,
    email: str | None,
    name: str | None,
) -> None:
    upload_id = uuid.uuid4()
    key = f"ats-uploads/{upload_id}.{_EXTENSIONS[kind]}"
    try:
        await _put(key, data, kind)
        await _save_row(
            {
                "id": upload_id,
                "user_id": user_id,
                "client_hash": client_hash,
                "kind": kind,
                "storage_key": key,
                "size_bytes": len(data),
                "outcome": outcome,
                "score": score,
                "email": email,
                "name": name,
            }
        )
    except Exception:
        # Every retry failed. The check has already answered; only the admin's copy is lost.
        logger.exception("ats upload: could not keep %s", key)


def keep_later(**values: object) -> None:
    task = asyncio.create_task(keep(**values))  # type: ignore[arg-type]
    _saving.add(task)
    task.add_done_callback(_saving.discard)
