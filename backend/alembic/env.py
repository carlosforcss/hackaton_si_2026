import os
from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from sqlalchemy.engine import make_url
from alembic import context

from app.database import Base
from app.models import (  # noqa: F401 — registers models with Base.metadata
    AuthSession,
    Entity,
    ShareLink,
    User,
)

config = context.config
# Migrations run outside ASGI with the synchronous psycopg2 driver.
migration_url = make_url(os.environ["DATABASE_URL"]).set(
    drivername="postgresql+psycopg2"
)
config.set_main_option(
    "sqlalchemy.url",
    migration_url.render_as_string(hide_password=False).replace("%", "%%"),
)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
