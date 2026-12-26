"""Tests use their own databases on the same server. The demo data is never touched."""
import os

os.environ["DB_NAME"] = "tadam_test"
os.environ["SEED_DAYS"] = "15"

import psycopg
import pytest
from psycopg.rows import dict_row

from backend import settings
from backend import setup as seed
from worker.runner import build_steps

BASE = "tadam_test_base"


def server():
    return psycopg.connect(**settings.conninfo("postgres", "postgres"), autocommit=True)


@pytest.fixture(scope="session")
def base():
    """The seeded starting point. Every test module gets a fresh copy of it."""
    with server() as c:
        c.execute("DROP DATABASE IF EXISTS tadam_test WITH (FORCE)")
        c.execute(f"DROP DATABASE IF EXISTS {BASE} WITH (FORCE)")
    seed.main()
    with server() as c:
        c.execute(f"ALTER DATABASE tadam_test RENAME TO {BASE}")
    yield
    with server() as c:
        c.execute("DROP DATABASE IF EXISTS tadam_test WITH (FORCE)")
        c.execute(f"DROP DATABASE IF EXISTS {BASE} WITH (FORCE)")


@pytest.fixture(scope="module")
def fresh(base):
    with server() as c:
        c.execute("DROP DATABASE IF EXISTS tadam_test WITH (FORCE)")
        c.execute(f"CREATE DATABASE tadam_test TEMPLATE {BASE}")


@pytest.fixture(scope="module")
def site(fresh):
    """The real website, called in this process."""
    from fastapi.testclient import TestClient

    from backend import security
    from backend.main import app
    security._lookups.tries = 100_000
    with TestClient(app, base_url="http://127.0.0.1:8030") as c:
        yield c


@pytest.fixture
def db(fresh):
    with psycopg.connect(**settings.conninfo("postgres"), autocommit=True, row_factory=dict_row) as c:
        yield c


@pytest.fixture
def act(fresh):
    """Calls a service as the website login, in one transaction."""
    def run(service, *args):
        with psycopg.connect(**settings.conninfo("tadam_app"), row_factory=dict_row) as c:
            return service(c, *args)
    return run


@pytest.fixture
def run_queue(fresh):
    """Does what the worker does: builds every queued run."""
    def go() -> list[bool]:
        done = []
        with psycopg.connect(**settings.conninfo("tadam_pipeline"), autocommit=True) as c:
            while row := c.execute("SELECT run_id FROM pipeline.runs WHERE status='queued' ORDER BY run_id LIMIT 1").fetchone():
                done.append(build_steps(row[0], settings.conninfo("tadam_pipeline")))
        return done
    return go
