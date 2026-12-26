"""Connection pool for the website login."""
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from . import settings

_pool: ConnectionPool | None = None


def start() -> None:
    global _pool
    _pool = ConnectionPool(kwargs={**settings.conninfo("tadam_app"), "row_factory": dict_row},
                           min_size=1, max_size=10, timeout=5, check=ConnectionPool.check_connection, open=True)


def stop() -> None:
    if _pool:
        _pool.close()


@contextmanager
def connection():
    """One transaction: commits at the end, rolls back on an error."""
    with _pool.connection() as conn:
        yield conn
