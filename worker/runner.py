"""Builds the five result tables of one run, in one transaction (plan, section 7.6)."""
import time

import psycopg
from psycopg import sql as pgsql

STEP_LIMIT = "60s"


def newest_versions(conn) -> list[tuple]:
    return conn.execute(
        "SELECT DISTINCT ON (s.position) s.step, v.version, v.sql_text FROM pipeline.steps s "
        "JOIN pipeline.step_versions v USING (step) ORDER BY s.position, v.version DESC").fetchall()


def build_steps(run_id: int, conninfo: dict) -> bool:
    """conninfo is the tadam_pipeline login. Progress goes over a second connection, so a failure is kept too."""
    t0 = time.monotonic()
    ok = True
    with psycopg.connect(**conninfo, autocommit=True) as notes, psycopg.connect(**conninfo) as work:
        # Company time moves with the real seconds of the run, counted from the request.
        now = "(SELECT requested_at FROM pipeline.runs WHERE run_id=%s) + make_interval(secs => %s)"

        def clock():
            return (run_id, time.monotonic() - t0)

        notes.execute(f"UPDATE pipeline.runs SET status='running', started_at={now} WHERE run_id=%s", (*clock(), run_id))
        work.execute(f"SET LOCAL statement_timeout='{STEP_LIMIT}'")
        for step, version, sql in newest_versions(notes):
            if not ok:
                notes.execute("INSERT INTO pipeline.step_runs (run_id,step,version,status,log_text) "
                              "VALUES (%s,%s,%s,'skipped','An earlier step failed.')", (run_id, step, version))
                continue
            notes.execute(f"INSERT INTO pipeline.step_runs (run_id,step,version,status,started_at) "
                          f"VALUES (%s,%s,%s,'running',{now})", (run_id, step, version, *clock()))
            s0 = time.monotonic()
            rows, status, text = None, "success", ""
            try:
                table = pgsql.Identifier("pipeline", step)
                work.execute(pgsql.SQL("DROP TABLE IF EXISTS {}").format(table))
                # prepare=True makes PostgreSQL refuse more than one statement
                cur = work.execute(pgsql.SQL("CREATE TABLE {} AS ").format(table).as_string(work) + sql, prepare=True)
                rows = cur.rowcount
                if step in ("clean_scans", "parcel_journeys", "parcel_promises", "delivery_results"):
                    work.execute(pgsql.SQL("CREATE INDEX ON {} (tracking_no)").format(table))
                work.execute(pgsql.SQL("ANALYZE {}").format(table))
                text = f"Built pipeline.{step} from version {version}: {rows} rows."
            except (psycopg.Error, ValueError) as e:
                ok, status, text = False, "failed", str(e)
            notes.execute(f"UPDATE pipeline.step_runs SET status=%s, rows_out=%s, log_text=%s, duration_ms=%s, "
                          f"finished_at={now} WHERE run_id=%s AND step=%s",
                          (status, rows, text, round((time.monotonic() - s0) * 1000), *clock(), run_id, step))
        if ok:
            work.execute("INSERT INTO pipeline.published_results (run_id,day,parcels,on_time,late,on_time_pct) "
                         "SELECT %s, day, parcels, on_time, late, on_time_pct FROM pipeline.daily_on_time", (run_id,))
            work.commit()
        else:
            work.rollback()
        notes.execute(f"UPDATE pipeline.runs SET status=%s, finished_at={now} WHERE run_id=%s",
                      ("success" if ok else "failed", *clock(), run_id))
    return ok
