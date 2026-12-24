"""Scores the new jobs for people who use Fresh jobs (and the daily job alert's
recipients), right after the daily collection, so their list is ready before they
open the page. Then exits.

Runs in GitHub Actions after the collection (.github/workflows/collect-jobs.yml),
where a long CPU run costs nothing, instead of on the API's small server. Safe to
run again: a ranking already scored from today's jobs and profile is skipped.

uv run python -m backend.modules.career_jobs.prescore
"""

import asyncio
import logging
import time
from datetime import UTC, datetime, timedelta

from backend.db.session import get_engine, get_sessionmaker
from backend.modules.career_jobs import rankings, service, store
from backend.modules.job_alerts.service import recipients as alert_recipients
from backend.modules.profiles.service import get_profile

logger = logging.getLogger(__name__)

# Who counts as using the page.
ACTIVE_WITHIN = timedelta(days=14)
# shortcut: one user at a time, ~2-3 minutes each on a GitHub runner, so about 15-20
# users fit; score users in parallel processes when more people use the page.
BUDGET = timedelta(minutes=45)


async def prescore() -> tuple[int, int]:
    """Scores everyone whose ranking is out of date. Returns (scored, left for their next visit)."""
    sessions = get_sessionmaker()
    async with sessions() as db:
        collection = await store.current(db)
        names = await service.names_of(db, collection)
        due = await rankings.recently_opened(db, datetime.now(UTC) - ACTIVE_WITHIN)
        # The daily job alert reads these people's rankings, opened Fresh jobs or not.
        listed = {user_id for user_id, _, _ in due}
        due = [
            (person.user_id, -1, -1)
            for person in await alert_recipients(db)
            if person.user_id not in listed
        ] + due
    deadline = time.monotonic() + BUDGET.total_seconds()
    scored = 0
    for index, (user_id, profile_version, collection_version) in enumerate(due):
        if time.monotonic() > deadline:
            return scored, len(due) - index
        try:
            async with sessions() as db:
                profile = await get_profile(db, user_id=user_id)
            if (profile.version, collection.version) == (profile_version, collection_version):
                continue
            ranking = await asyncio.to_thread(service.score_all, profile, collection.jobs, names)
            await rankings.save(user_id, profile.version, collection.version, ranking)
            scored += 1
        except Exception:  # One person's profile must not stop everyone else's list.
            logger.exception("prescoring fresh jobs failed user=%s", user_id)
    return scored, 0


async def main() -> None:
    try:
        scored, left = await prescore()
    finally:
        await get_engine().dispose()
    print(f"Scored fresh jobs ahead of time for {scored} people; {left} left for their visit.")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    asyncio.run(main())
