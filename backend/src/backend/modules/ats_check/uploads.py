"""Every resume sent to the ATS checker, kept in R2 with a row saying how it went,
for the admin's ATS uploads page. Saved after the answer has gone out, so a slow
or failing upload never slows or breaks a check."""

import asyncio
import logging
import uuid

from backend.core import storage
from backend.db.session import get_sessionmaker
from backend.modules.ats_check.models import AtsUpload

logger = logging.getLogger(__name__)

CONTENT_TYPES = {"pdf": "application/pdf", "text": "text/plain; charset=utf-8"}
_EXTENSIONS = {"pdf": "pdf", "text": "txt"}

# Saves that outlive their request; held here so they aren't garbage-collected mid-save.
_saving: set[asyncio.Task[None]] = set()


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
        await storage.put_file(key, data, content_type=CONTENT_TYPES[kind])
        async with get_sessionmaker()() as session:
            session.add(
                AtsUpload(
                    id=upload_id,
                    user_id=user_id,
                    client_hash=client_hash,
                    kind=kind,
                    storage_key=key,
                    size_bytes=len(data),
                    outcome=outcome,
                    score=score,
                    email=email,
                    name=name,
                )
            )
            await session.commit()
    except Exception:
        # The check has already answered; only the admin's copy is lost.
        logger.exception("ats upload: could not keep %s", key)


def keep_later(**values: object) -> None:
    task = asyncio.create_task(keep(**values))  # type: ignore[arg-type]
    _saving.add(task)
    task.add_done_callback(_saving.discard)
