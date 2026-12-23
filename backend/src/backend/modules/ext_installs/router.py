from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core import posthog
from backend.core.client_ip import client_ip
from backend.core.config import get_settings
from backend.db.session import get_db
from backend.modules.ext_installs import service
from backend.modules.ext_installs.schemas import InstallEventsWrite

# No sign-in on these: they follow installs that have no account yet.
router = APIRouter(prefix="/extension/installs", tags=["extension"])

_INSTALL_ID = r"^[0-9a-f-]{36}$"


@router.post("/events", status_code=204)
async def record_install_events(
    payload: InstallEventsWrite,
    background: BackgroundTasks,
    ip: str = Depends(client_ip),
    db: AsyncSession = Depends(get_db),
) -> None:
    """An install's steps before it is connected: from the extension (installed,
    setup opened...) and from the website's setup pages (page seen, signed in...).
    """
    await service.record(db, payload, ip)
    now = datetime.now(UTC)
    # Until sign-in the install id is the person; sign-in joins it to the account.
    about = payload.install.model_dump(exclude={"id"}, exclude_none=True)
    batch = [event.to_posthog(payload.install.id, now) for event in payload.events]
    for event in batch:
        event["properties"]["$set"] = {f"ext_{key}": value for key, value in about.items()}
    background.add_task(posthog.capture, batch)


@router.get("/{install_id}/uninstalled", response_class=RedirectResponse, status_code=303)
async def install_removed(
    install_id: Annotated[str, Path(pattern=_INSTALL_ID)],
    background: BackgroundTasks,
    v: Annotated[str | None, Query(max_length=20, pattern=r"^[0-9.]+$")] = None,
    db: AsyncSession = Depends(get_db),
) -> RedirectResponse:
    """Chrome opens this when the extension is removed. It records the removal and
    sends the person on to a page asking why (one click, optional)."""
    await service.uninstalled(db, install_id, v)
    background.add_task(
        posthog.capture,
        [
            {
                "event": "extension_uninstalled",
                "distinct_id": install_id,
                "properties": {"source": "extension", "$app_version": v},
            }
        ],
    )
    return RedirectResponse(
        f"{get_settings().dashboard_url}/goodbye?install={install_id}&src=ext"
        + (f"&v={v}" if v else ""),
        status_code=303,
    )
