import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from backend.core.config import get_settings
from backend.db.base import Base
from backend.db.session import connect_args

# Importing each module's models here registers them on Base.metadata,
# which is what makes `alembic revision --autogenerate` pick them up.
from backend.modules.admin import models as admin_models  # noqa: F401
from backend.modules.ai_calls import models as ai_calls_models  # noqa: F401
from backend.modules.applications import models as applications_models  # noqa: F401
from backend.modules.ats_check import models as ats_check_models  # noqa: F401
from backend.modules.billing import models as billing_models  # noqa: F401
from backend.modules.career_jobs import models as career_jobs_models  # noqa: F401
from backend.modules.credits import models as credits_models  # noqa: F401
from backend.modules.domain_catalogs import models as domain_catalogs_models  # noqa: F401
from backend.modules.email_sender import models as email_sender_models  # noqa: F401
from backend.modules.errors import models as errors_models  # noqa: F401
from backend.modules.ext_events import models as ext_events_models  # noqa: F401
from backend.modules.ext_installs import models as ext_installs_models  # noqa: F401
from backend.modules.extension import models as extension_models  # noqa: F401
from backend.modules.feature_usage import models as feature_usage_models  # noqa: F401
from backend.modules.inbox import models as inbox_models  # noqa: F401
from backend.modules.job_alerts import models as job_alerts_models  # noqa: F401
from backend.modules.llm_keys import models as llm_keys_models  # noqa: F401
from backend.modules.matches import models as matches_models  # noqa: F401

# Parked with mock interviews: uncomment together with the router and its migration.
# from backend.modules.mock_interviews import models as mock_interviews_models  # noqa: F401
from backend.modules.previews import models as previews_models  # noqa: F401
from backend.modules.profiles import models as profiles_models  # noqa: F401
from backend.modules.referrals import models as referrals_models  # noqa: F401
from backend.modules.resumes import models as resumes_models  # noqa: F401
from backend.modules.saved_answers import models as saved_answers_models  # noqa: F401
from backend.modules.search_indexing import models as search_indexing_models  # noqa: F401
from backend.modules.shares import models as shares_models  # noqa: F401
from backend.modules.social import models as social_models  # noqa: F401
from backend.modules.start_page import models as start_page_models  # noqa: F401
from backend.modules.throttle import models as throttle_models  # noqa: F401
from backend.modules.users import models as users_models  # noqa: F401
from backend.modules.visits import models as visits_models  # noqa: F401
from backend.modules.waitlist import models as waitlist_models  # noqa: F401

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

config.set_main_option("sqlalchemy.url", get_settings().database_url)

target_metadata = Base.metadata

# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


# Any fixed number; every copy of the API must use the same one.
MIGRATION_LOCK_KEY = 815_204_771


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)

    with context.begin_transaction():
        # Every API copy runs migrations when it starts. If two start together, the
        # second waits here until the first commits, then finds nothing left to do.
        # A transaction lock (not a session lock) so it also holds through Neon's pooler.
        connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": MIGRATION_LOCK_KEY})
        context.run_migrations()


async def run_async_migrations() -> None:
    """In this scenario we need to create an Engine
    and associate a connection with the context.

    """

    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args(get_settings().database_url),
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""

    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
