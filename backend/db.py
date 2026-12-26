"""Connection pool for the website login."""
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from . import settings

pool = ConnectionPool(kwargs={**settings.conninfo("tadam_app"), "row_factory": dict_row},
                      min_size=1, max_size=10, open=False, timeout=5)


@contextmanager
def connection():
    """One transaction: commits at the end, rolls back on an error."""
    with pool.connection() as conn:
        yield conn
