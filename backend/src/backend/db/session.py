import uuid
from collections.abc import AsyncGenerator
from functools import lru_cache
from typing import Any

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from backend.core.config import get_settings


def connect_args(database_url: str) -> dict[str, Any]:
    """Driver settings for the database at this URL.

    Neon's pooled address (a host ending in "-pooler") hands each transaction to
    whichever server connection is free, so a statement asyncpg prepared on one
    connection may not exist on the next. Through the pooler, asyncpg keeps no
    statement cache and gives each prepared statement a unique name.
    """
    host = make_url(database_url).host or ""
    if "-pooler" not in host:
        return {}
    return {
        "statement_cache_size": 0,
        "prepared_statement_name_func": lambda: f"__asyncpg_{uuid.uuid4()}__",
    }


@lru_cache
def get_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout_seconds,
        connect_args=connect_args(settings.database_url),
        echo=settings.db_echo,
    )


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_db() -> AsyncGenerator[AsyncSession]:
    """FastAPI dependency: one session per request, committed on success,
    rolled back on any error so a failed request never leaves a half-written row.
    """
    async with get_sessionmaker()() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
