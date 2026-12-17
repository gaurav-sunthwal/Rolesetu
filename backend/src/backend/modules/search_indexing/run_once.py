"""Tells search engines about the site's pages once, then exits.

GitHub Actions runs this every day, after the job collection
(.github/workflows/collect-jobs.yml): Google gets the sitemaps, and IndexNow
(Bing and others) every page that is new or changed since the last run. Then asks
Google which pages it has indexed, for admin -> Google & Bing.

uv run python -m backend.modules.search_indexing.run_once
"""

import asyncio
import logging

from backend.db.session import get_engine
from backend.modules.search_indexing.index_status import check_pages
from backend.modules.search_indexing.service import notify_indexnow, submit_sitemaps


async def main() -> None:
    try:
        results = await asyncio.gather(
            submit_sitemaps(), notify_indexnow(), check_pages(), return_exceptions=True
        )
    finally:
        await get_engine().dispose()
    # One failing does not stop the other, but the workflow run still fails, so it is seen.
    failures = [result for result in results if isinstance(result, Exception)]
    if failures:
        raise ExceptionGroup("telling search engines failed", failures)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    asyncio.run(main())
