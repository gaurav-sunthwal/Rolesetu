"""Collects jobs once, if a collection is due, then exits.

GitHub Actions runs this every day (.github/workflows/collect-jobs.yml). The API's
own hourly loop (`schedule.keep_collecting`) cannot finish a run on a host that
sleeps when idle, as Render's free plan does. Both use the same lease in the
database, so they never collect at the same time.

uv run python -m backend.modules.career_jobs.run_once
"""

import asyncio
import logging

from backend.db.session import get_engine
from backend.modules.career_jobs.schedule import run_if_due


async def main() -> None:
    try:
        collected = await run_if_due()
    finally:
        await get_engine().dispose()
    # A failed run raises, so the process exits non-zero and the workflow run fails.
    print("Collected jobs." if collected else "Not due yet, or another server is collecting.")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    asyncio.run(main())
