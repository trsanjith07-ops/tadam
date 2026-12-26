"""Creates and fills the database once: python -m backend.setup. A second start changes nothing."""
import hashlib
import sys
import time as clock_time
from datetime import datetime, time, timedelta

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

from worker.runner import build_steps

from . import settings
from .clock import INDIA
from .services.simulator import parcels_for

SCHEMA = settings.ROOT / "backend" / "schema"
MODELS = settings.ROOT / "worker" / "models"


def create_logins() -> None:
    with psycopg.connect(**settings.conninfo("postgres", "postgres"), autocommit=True) as conn:
        for role in ("tadam_app", "tadam_pipeline", "tadam_reader"):
            password = settings.conninfo(role)["password"]
            verb = "ALTER" if conn.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone() else "CREATE"
            conn.execute(sql.SQL(verb + " ROLE {} LOGIN PASSWORD {}").format(sql.Identifier(role), sql.Literal(password)))
        if not conn.execute("SELECT 1 FROM pg_database WHERE datname=%s", (settings.DB_NAME,)).fetchone():
            conn.execute(sql.SQL("CREATE DATABASE {} ENCODING 'UTF8' TEMPLATE template0").format(sql.Identifier(settings.DB_NAME)))


def copy(conn, table: str, columns: str, rows: list[tuple]) -> None:
    with conn.cursor().copy(f"COPY {table} ({columns}) FROM STDIN") as out:
        for row in rows:
            out.write_row(row)


def fill(conn) -> int:
    conn.execute((SCHEMA / "01_schema.sql").read_text(encoding="utf-8"))
    conn.execute((SCHEMA / "02_roles.sql").read_text(encoding="utf-8"))
    conn.execute((SCHEMA / "03_seed.sql").read_text(encoding="utf-8"))
    last = settings.COMPANY_START
    first = last - timedelta(days=settings.SEED_DAYS - 1)
    evening = datetime.combine(last, time(22), INDIA)
    conn.execute("INSERT INTO app.company_clock (business_date, company_time) VALUES (%s,%s)", (last, evening))

    stations = conn.execute("SELECT * FROM ops.stations WHERE kind='station' ORDER BY station_code").fetchall()
    services = {r["service_code"]: r for r in conn.execute("SELECT * FROM ops.services")}
    promises = {(r["station_code"], r["service_code"]): r["promised_time"] for r in conn.execute("SELECT * FROM ops.delivery_promises")}
    sort_for = {"South": "SCS", "West": "SNG", "North": "SNG"}

    parcels, bookings, scans, next_no = [], [], [], 1
    for n in range(-3, settings.SEED_DAYS):
        p, b, s = parcels_for(first + timedelta(days=n), next_no, stations, services, promises, sort_for)
        next_no += len(p)
        if n < 0:  # booked before the first day: keep only parcels promised from the first day on
            keep = {r[0] for r in p if r[7] >= first}
            p, b, s = [r for r in p if r[0] in keep], [r for r in b if r[0] in keep], [r for r in s if r[0] in keep]
        parcels += p; bookings += b; scans += s

    copy(conn, "ops.parcels", "tracking_no,service_code,origin_station,dest_station,weight_g,price_paise,booked_at,promise_date,status,source", parcels)
    copy(conn, "app.bookings", "tracking_no,booking_ref,request_key,sender_name,sender_phone,sender_address,receiver_name,receiver_phone,receiver_address,contents,note", bookings)
    done = sorted((s for s in scans if s[3] <= evening), key=lambda s: s[4])
    cols = "tracking_no,station_code,event_type,event_at,received_at,batch_id"
    copy(conn, "ops.scans", cols + ",recorded_by", [(*s, f"scanner {s[1]}") for s in done])
    copy(conn, "app.planned_scans", cols, [s for s in scans if s[3] > evening])
    conn.execute("""UPDATE ops.parcels p SET status = CASE l.event_type WHEN 'DELIVERED' THEN 'delivered'
                      WHEN 'OUT_FOR_DELIVERY' THEN 'out_for_delivery' ELSE 'in_transit' END
                    FROM (SELECT DISTINCT ON (tracking_no) tracking_no, event_type FROM ops.scans
                          ORDER BY tracking_no, event_at DESC) l WHERE l.tracking_no = p.tracking_no""")

    deployed = datetime.combine(first - timedelta(days=14), time(11), INDIA)
    for path in sorted(MODELS.glob("*.sql")):
        text = path.read_text(encoding="utf-8").strip()
        conn.execute("INSERT INTO pipeline.step_versions VALUES (%s,1,%s,%s,'First version','Arun Prakash',%s)",
                     (path.stem.split("_", 1)[1], text, hashlib.sha256(text.encode()).hexdigest(), deployed))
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
