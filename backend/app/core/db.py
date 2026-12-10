from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

# Prepared statements are off because hosted connection poolers (Neon, PgBouncer) share connections.
engine = create_engine(
    get_settings().database_url, pool_pre_ping=True, pool_size=10, max_overflow=10,
    connect_args={"prepare_threshold": None},
)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as db:
        yield db
