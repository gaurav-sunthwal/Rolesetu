import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.v1.router import api_router
from backend.core.config import get_settings
from backend.core.exceptions import register_exception_handlers
from backend.core.timing import add_timing, watch_queries
from backend.db.session import get_engine
from backend.modules.billing import razorpay
from backend.modules.billing import reminders as payment_reminders
from backend.modules.career_jobs import schedule as career_jobs_schedule
from backend.modules.career_jobs import service as career_jobs_service
from backend.modules.feedback import service as feedback
from backend.modules.job_alerts import service as job_alerts
from backend.modules.matches.local import semantic
from backend.modules.social import publisher as social_publisher


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
    # Load the embedding model in the background, so startup is not held up and
    # the first job check does not pay for it.
    warm = asyncio.create_task(asyncio.to_thread(semantic.warm_up))
    # The job pages and sitemaps read this summary; built on demand it outlasts their wait.
    market = asyncio.create_task(career_jobs_service.keep_market_warm())
    collector = (
        asyncio.create_task(career_jobs_schedule.keep_collecting())
        if get_settings().collects_career_jobs
        else None
    )
    feedback_emails = asyncio.create_task(feedback.run_forever())
    payment_emails = asyncio.create_task(payment_reminders.run_forever())
    job_alert_emails = asyncio.create_task(job_alerts.run_forever())
    social_posts = (
        asyncio.create_task(social_publisher.run_forever())
        if get_settings().publishes_social_posts
        else None
    )
    yield
    payment_emails.cancel()
    job_alert_emails.cancel()
    await razorpay.close()
    if social_posts is not None:
        social_posts.cancel()
    warm.cancel()
    market.cancel()
    if collector is not None:
        collector.cancel()
    feedback_emails.cancel()
    await get_engine().dispose()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="Rolesetu API",
        lifespan=lifespan,
        # The schema is for local development. Production does not publish it.
        docs_url="/docs" if settings.debug else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.debug else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    add_timing(app)
    watch_queries(get_engine())
    register_exception_handlers(app)
    app.include_router(api_router)

    # Also under /api/v1, so it can be reached through the website's /api proxy, the
    # same path users take. The deploy workflow polls it until `commit` is the one
    # it just shipped.
    @app.get("/health")
    @app.get("/api/v1/health")
    async def health() -> dict[str, str]:
        if not settings.semantic_matching:
            matcher = "off"
        else:
            matcher = "ready" if semantic.get_matcher() is not None else "loading"
        return {
            "status": "ok",
            "semantic_matcher": matcher,
            "commit": settings.render_git_commit or "unknown",
        }

    return app


app = create_app()
