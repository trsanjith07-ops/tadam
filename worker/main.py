"""The pipeline worker: takes queued runs, one at a time. Uses only the tadam_pipeline login."""
import logging
import time

import psycopg

from backend import settings

from .runner import build_steps

log = logging.getLogger("tadam.worker")
ONLY_ONE = 5440  # advisory lock number: two workers never build at the same time


def work() -> None:
    info = settings.conninfo("tadam_pipeline")
    with psycopg.connect(**info, autocommit=True) as conn:
        conn.execute("SELECT pg_advisory_lock(%s)", (ONLY_ONE,))
        # A run that is still "running" belonged to a worker that stopped. Its tables were rolled back.
        conn.execute("UPDATE pipeline.step_runs SET status='failed', log_text='The worker stopped during this step.' WHERE status='running'")
        conn.execute("UPDATE pipeline.runs SET status='failed', finished_at=requested_at WHERE status='running'")
        log.info("worker is ready")
        while True:
            row = conn.execute("""UPDATE pipeline.runs SET status='running' WHERE run_id =
                (SELECT run_id FROM pipeline.runs WHERE status='queued' ORDER BY run_id FOR UPDATE SKIP LOCKED LIMIT 1)
                RETURNING run_id""").fetchone()
            if row:
                ok = build_steps(row[0], info)
                log.info("run %s %s", row[0], "finished" if ok else "failed")
            else:
                time.sleep(0.5)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    while True:
        try:
            work()
        except psycopg.OperationalError:
            log.warning("database is not ready, trying again")
            time.sleep(2)


if __name__ == "__main__":
    main()
