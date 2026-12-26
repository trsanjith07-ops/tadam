"""Creates and fills the database once: python -m backend.setup. A second start changes nothing."""
import os
import sys
import time as clock_time
from datetime import datetime, time, timedelta

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

from worker.runner import build_steps

from . import settings
from .clock import INDIA
from .services import passwords, stations
from .services.history import services_on, write_history
from .services.simulator import BOOKING_COLUMNS, PARCEL_COLUMNS, SCAN_COLUMNS, copy, parcels_for

SCHEMA = settings.ROOT / "backend" / "schema"
PEOPLE = [("Meera Nair", "meera@tadam.example", "operations"), ("Arun Prakash", "arun@tadam.example", "engineer"),
          ("Farah Khan", "farah@tadam.example", "admin")]
MODELS = settings.ROOT / "worker" / "models"


def create_logins() -> None:
    with psycopg.connect(**settings.conninfo("postgres", "postgres"), autocommit=True) as conn:
        for role in ("tadam_app", "tadam_pipeline", "tadam_reader"):
            password = settings.conninfo(role)["password"]
            verb = "ALTER" if conn.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone() else "CREATE"
            conn.execute(sql.SQL(verb + " ROLE {} LOGIN PASSWORD {}").format(sql.Identifier(role), sql.Literal(password)))
        if not conn.execute("SELECT 1 FROM pg_database WHERE datname=%s", (settings.DB_NAME,)).fetchone():
            conn.execute(sql.SQL("CREATE DATABASE {} ENCODING 'UTF8' TEMPLATE template0").format(sql.Identifier(settings.DB_NAME)))


def fill(conn) -> int:
    for name in ("01_schema.sql", "01b_additions.sql", "02_roles.sql", "03_seed.sql"):
        conn.execute((SCHEMA / name).read_text(encoding="utf-8"))
    last = settings.COMPANY_START
    first = last - timedelta(days=settings.SEED_DAYS - 1)
    evening = datetime.combine(last, time(22), INDIA)
    conn.execute("INSERT INTO app.company_clock (business_date, company_time) VALUES (%s,%s)", (last, evening))

    station_rows = conn.execute("SELECT * FROM ops.stations WHERE kind='station' ORDER BY station_code").fetchall()
    services = {r["service_code"]: r for r in conn.execute("SELECT * FROM ops.services")}
    promises, sort_for = stations.promises(conn), stations.sort_centres(conn)

    parcels, bookings, scans, next_no = [], [], [], 1
    for n in range(-3, settings.SEED_DAYS):
        day = first + timedelta(days=n)
        p, b, s = parcels_for(day, next_no, station_rows, services_on(services, day), promises, sort_for)
        next_no += len(p)
        if n < 0:  # booked before the first day: keep only parcels promised from the first day on
            keep = {r[0] for r in p if r[7] >= first}
            p, b, s = [r for r in p if r[0] in keep], [r for r in b if r[0] in keep], [r for r in s if r[0] in keep]
        parcels += p; bookings += b; scans += s

    done = sorted((s for s in scans if s[3] <= evening), key=lambda s: s[4])
    newest: dict[str, tuple] = {}
    for s in done:
        if s[0] not in newest or s[3] > newest[s[0]][3]:
            newest[s[0]] = s
    status = {tn: {"DELIVERED": "delivered", "OUT_FOR_DELIVERY": "out_for_delivery"}.get(s[2], "in_transit") for tn, s in newest.items()}
    copy(conn, "ops.parcels", PARCEL_COLUMNS, [(*p[:8], status[p[0]], p[9]) for p in parcels])
    copy(conn, "app.bookings", BOOKING_COLUMNS, bookings)
    copy(conn, "ops.scans", SCAN_COLUMNS + ",recorded_by", [(*s, f"scanner {s[1]}") for s in done])
    copy(conn, "app.planned_scans", SCAN_COLUMNS, [s for s in scans if s[3] > evening])

    write_history(conn, {p.stem.split("_", 1)[1]: p.read_text(encoding="utf-8").strip() for p in sorted(MODELS.glob("*.sql"))})
    for name, email, role in PEOPLE:
        password = os.environ[f"STAFF_PASSWORD_{name.split()[0].upper()}"]
        conn.execute("INSERT INTO app.users (email,full_name,role,password_hash) VALUES (%s,%s,%s,%s)", (email, name, role, passwords.make(password)))
    conn.execute("INSERT INTO app.step_drafts (step,title,sql_text,author,updated_at) VALUES ('parcel_promises','Simplify the promise lookup',%s,'Arun Prakash',%s)",
                 ((SCHEMA / "draft_parcel_promises.sql").read_text(encoding="utf-8").strip(), datetime(2027, 1, 3, 22, 18, tzinfo=INDIA)))
    run_id = conn.execute("INSERT INTO pipeline.runs (business_date,trigger,status,requested_by,requested_at) "
                          "VALUES (%s,'setup','queued','setup',%s) RETURNING run_id",
                          (last, evening + timedelta(minutes=2))).fetchone()["run_id"]
    conn.execute("UPDATE app.company_clock SET company_time = company_time + interval '5 minutes'")
    return run_id


def main() -> None:
    t0 = clock_time.monotonic()
    create_logins()
    with psycopg.connect(**settings.conninfo("postgres"), row_factory=dict_row) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(8030)")
        if conn.execute("SELECT to_regclass('app.company_clock') AS t").fetchone()["t"]:
            print("Database is ready. Nothing to seed.")
            return
        run_id = fill(conn)
    with psycopg.connect(**settings.conninfo("postgres"), autocommit=True) as conn:
        conn.execute("ANALYZE")
    if not build_steps(run_id, settings.conninfo("tadam_pipeline")):
        sys.exit("The first pipeline run failed. See pipeline.step_runs.")
    print(f"Database filled with {settings.SEED_DAYS} days in {clock_time.monotonic() - t0:.1f} s.")


if __name__ == "__main__":
    main()
