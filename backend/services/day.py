"""Close the day: the next company date, its scans, and a pipeline run. One transaction, never twice at once."""
from datetime import datetime, time, timedelta

import psycopg

from ..clock import INDIA
from ..errors import ApiError
from . import stations
from .changes import log_change
from .simulator import BOOKING_COLUMNS, PARCEL_COLUMNS, SCAN_COLUMNS, copy, parcels_for

STATUS_SQL = """UPDATE ops.parcels p SET status = CASE l.event_type WHEN 'DELIVERED' THEN 'delivered'
                  WHEN 'OUT_FOR_DELIVERY' THEN 'out_for_delivery' ELSE 'in_transit' END
                FROM (SELECT DISTINCT ON (tracking_no) tracking_no, event_type FROM ops.scans
                      WHERE tracking_no = ANY(%s) ORDER BY tracking_no, event_at DESC, scan_id DESC) l
                WHERE l.tracking_no = p.tracking_no"""


def add_run(conn, business_date, trigger: str, by: str, at: datetime) -> int:
    try:
        return conn.execute("INSERT INTO pipeline.runs (business_date,trigger,status,requested_by,requested_at) "
                            "VALUES (%s,%s,'queued',%s,%s) RETURNING run_id", (business_date, trigger, by, at)).fetchone()["run_id"]
    except psycopg.errors.UniqueViolation:
        raise ApiError("conflict", "A pipeline run is still open. Wait until it is finished.")


def close_day(conn, by: str) -> dict:
    clock = conn.execute("SELECT business_date, company_time FROM app.company_clock FOR UPDATE").fetchone()
    if conn.execute("SELECT 1 FROM pipeline.runs WHERE status IN ('queued','running')").fetchone():
        raise ApiError("conflict", "A pipeline run is still open. Wait until it is finished, then close the day.")
    day = clock["business_date"] + timedelta(days=1)
    evening = datetime.combine(day, time(22), INDIA)
    now = max(evening, clock["company_time"] + timedelta(minutes=1)).astimezone(INDIA)
    conn.execute("UPDATE app.company_clock SET business_date=%s, company_time=%s", (day, now))

    called = stations.final_codes(conn)
    first_stations = conn.execute("SELECT * FROM ops.stations WHERE kind='station' AND station_code NOT IN "
                                  "(SELECT new_code FROM ops.station_merges) ORDER BY station_code").fetchall()
    services = {r["service_code"]: r for r in conn.execute("SELECT * FROM ops.services")}
    last_no = conn.execute("SELECT COALESCE(max(substr(tracking_no,4)::int),0) AS n FROM ops.parcels WHERE source='generated'").fetchone()["n"]
    parcels, bookings, scans = parcels_for(day, last_no + 1, first_stations, services, stations.promises(conn),
                                           stations.sort_centres(conn), called)
    copy(conn, "ops.parcels", PARCEL_COLUMNS, parcels)
    copy(conn, "app.bookings", BOOKING_COLUMNS, bookings)
    copy(conn, "app.planned_scans", SCAN_COLUMNS, scans)

    moved = conn.execute(f"DELETE FROM app.planned_scans WHERE event_at <= %s RETURNING {SCAN_COLUMNS}", (evening,)).fetchall()
    moved.sort(key=lambda r: r["received_at"])
    rows = []
    for r in moved:
        code = called.get(r["station_code"], r["station_code"])
        rows.append((r["tracking_no"], code, r["event_type"], r["event_at"], r["received_at"], r["batch_id"].replace(r["station_code"], code, 1), f"scanner {code}"))
    copy(conn, "ops.scans", SCAN_COLUMNS + ",recorded_by", rows)
    conn.execute(STATUS_SQL, (list({r["tracking_no"] for r in moved}),))
    log_change(conn, "setting", "company date", f"Closed the day and moved to {day:%d %B %Y}".replace(" 0", " "),
               str(clock["business_date"]), str(day), by, now)
    run_id = add_run(conn, day, "day_close", by, now)
    return {"business_date": day, "run_id": run_id, "scans": len(rows), "parcels": len(parcels)}
