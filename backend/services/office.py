"""What the staff area reads: dashboard, parcels, stations, runs and changes. And the smaller changes it makes."""
import csv
import io
import re
from datetime import date, datetime
from statistics import median

from .. import clock
from ..errors import ApiError
from . import stations
from .changes import log_change, remember
from .day import STATUS_SQL
from .history import rupees
from .tracking import EVENT_TEXT

PAGE = 50


def dashboard(conn) -> dict:
    # A run replaces these tables in this order. Taking them in the same order means the two can never wait for each other.
    conn.execute("LOCK TABLE pipeline.delivery_results, pipeline.daily_on_time IN ACCESS SHARE MODE")
    days = conn.execute("""SELECT d.day, d.parcels, d.on_time, d.late, d.on_time_pct::float AS on_time_pct, f.on_time_pct::float AS first_published
        FROM pipeline.daily_on_time d
        LEFT JOIN LATERAL (SELECT on_time_pct FROM pipeline.published_results r WHERE r.day=d.day ORDER BY run_id LIMIT 1) f ON true
        ORDER BY d.day DESC LIMIT 56""").fetchall()[::-1]
    last = days[-1] if days else None
    out = {"business_date": clock.business_date(conn), "last_day": last, "usual": None, "lower_than_usual": False, "days": days, "late_by_station": []}
    if last:
        before = [float(r["on_time_pct"]) for r in conn.execute(
            """SELECT DISTINCT ON (day) day, on_time_pct FROM pipeline.published_results
               WHERE day < %s AND extract(isodow FROM day) = extract(isodow FROM %s::date) ORDER BY day, run_id""", (last["day"], last["day"]))]
        if before:
            out["usual"] = {"on_time_pct": round(median(before), 1), "weeks": len(before)}
            out["lower_than_usual"] = round(out["usual"]["on_time_pct"] - last["on_time_pct"], 1) >= 4
        out["late_by_station"] = conn.execute("""SELECT r.delivery_station AS code, s.name, s.city, count(*) AS parcels, count(*) FILTER (WHERE NOT r.on_time) AS late
            FROM pipeline.delivery_results r JOIN ops.stations s ON s.station_code=r.delivery_station WHERE r.promise_date=%s
            GROUP BY 1,2,3 ORDER BY late DESC, s.name""", (last["day"],)).fetchall()
    run = conn.execute("SELECT max(run_id) AS id FROM pipeline.runs").fetchone()["id"]
    out["last_run"] = run_details(conn, run) if run else None
    return out


# ---- parcels

RESULT = "CASE WHEN p.status='cancelled' THEN 'cancelled' WHEN r.on_time THEN 'on time' WHEN NOT r.on_time THEN 'late' ELSE '' END"


def _where(f: dict) -> tuple[str, dict]:
    parts, q = ["true"], re.sub(r"[\s()+-]", "", f.get("q") or "").upper()
    if re.fullmatch(r"(91|0)?\d{10}", q):
        parts.append("(b.sender_phone=%(phone)s OR b.receiver_phone=%(phone)s)")
    elif q:
        parts.append("(p.tracking_no=%(q)s OR b.booking_ref=%(q)s)")
    for key, test in {"date_from": "p.promise_date >= %(date_from)s", "date_to": "p.promise_date <= %(date_to)s",
                      "station": "(p.dest_station=%(station)s OR p.origin_station=%(station)s)", "service": "p.service_code=%(service)s", "status": "p.status=%(status)s"}.items():
        if f.get(key):
            parts.append(test)
    if f.get("late"):
        parts.append("r.on_time = false")
    return " AND ".join(parts), {**f, "q": q, "phone": q[-10:]}


SOURCE = "ops.parcels p JOIN app.bookings b USING (tracking_no) LEFT JOIN pipeline.delivery_results r USING (tracking_no)"


def parcels(conn, f: dict, page: int) -> dict:
    where, values = _where(f)
    total = conn.execute(f"SELECT count(*) AS n FROM {SOURCE} WHERE {where}", values).fetchone()["n"]
    rows = conn.execute(f"""SELECT p.tracking_no, p.service_code AS service, p.origin_station AS origin, p.dest_station AS dest, p.promise_date, p.status, {RESULT} AS result
        FROM {SOURCE} WHERE {where} ORDER BY p.promise_date DESC, p.tracking_no DESC LIMIT {PAGE} OFFSET %(skip)s""", {**values, "skip": (page - 1) * PAGE}).fetchall()
    return {"total": total, "page": page, "pages": max(1, -(-total // PAGE)), "rows": rows}


def safe_cell(v) -> str:
    """A text that starts like a formula gets an apostrophe, so a spreadsheet shows it and does not run it."""
    s = "" if v is None else str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


def parcels_csv(conn, f: dict):
    """The filtered parcels without names, phones or addresses."""
    where, values = _where(f)
    out = io.StringIO()
    w = csv.writer(out)
    head = ["tracking_no", "service", "from_station", "to_station", "weight_g", "price_rupees", "booked_at", "promise_date", "status", "delivered_at", "result"]
    w.writerow(head)
    for r in conn.execute(f"""SELECT p.tracking_no, p.service_code, p.origin_station, p.dest_station, p.weight_g, p.price_paise/100.0 AS price,
            to_char(p.booked_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI') AS booked, p.promise_date, p.status,
            to_char(r.delivered_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI') AS delivered, {RESULT} AS result
            FROM {SOURCE} WHERE {where} ORDER BY p.promise_date, p.tracking_no""", values):
        r["price"] = f"{r['price']:.2f}"
        w.writerow([safe_cell(v) for v in r.values()])
    return "\ufeff" + out.getvalue()


def parcel(conn, no: str) -> dict:
    p = conn.execute("""SELECT p.*, v.name AS service_name, o.name AS origin_name, o.city AS origin_city, d.name AS dest_name, d.city AS dest_city,
            b.booking_ref, b.sender_name, b.sender_phone, b.sender_address, b.receiver_name, b.receiver_phone, b.receiver_address, b.contents, b.note
        FROM ops.parcels p JOIN app.bookings b USING (tracking_no) JOIN ops.services v USING (service_code)
        JOIN ops.stations o ON o.station_code=p.origin_station JOIN ops.stations d ON d.station_code=p.dest_station WHERE tracking_no=%s""", (no,)).fetchone()
    if not p:
        raise ApiError("not_found", "We have no parcel with this number.")
    p["scans"] = [{**s, "text": EVENT_TEXT[s["event"]]} for s in conn.execute("""SELECT s.scan_id AS id, s.event_type AS event, s.station_code AS station, t.name AS station_name, s.event_at,
        s.received_at, s.batch_id, s.recorded_by FROM ops.scans s JOIN ops.stations t USING (station_code) WHERE tracking_no=%s ORDER BY s.event_at DESC, s.scan_id DESC""", (no,)).fetchall()]
    p["result"] = conn.execute("""SELECT delivery_station, to_char(promised_time,'HH24:MI') AS promised_time, promised_at, delivered_at, on_time
        FROM pipeline.delivery_results WHERE tracking_no=%s""", (no,)).fetchone()
    p["next_scans"] = [{"event": e, "text": EVENT_TEXT[e]} for e in next_events(p["scans"], p["status"])]
    p["company_time"] = conn.execute("SELECT company_time FROM app.company_clock").fetchone()["company_time"].astimezone(clock.INDIA)
    return p


NEXT = {None: ["PICKED_UP"], "PICKED_UP": ["ARRIVED_SORT"], "ARRIVED_SORT": ["DEPARTED_SORT"], "DEPARTED_SORT": ["ARRIVED_STATION"], "ARRIVED_STATION": ["OUT_FOR_DELIVERY"],
        "OUT_FOR_DELIVERY": ["DELIVERED", "DELIVERY_FAILED"], "DELIVERY_FAILED": ["OUT_FOR_DELIVERY"], "DELIVERED": []}
ORDER = list(EVENT_TEXT)


def next_events(scans: list[dict], status: str) -> list[str]:
    return [] if status == "cancelled" else NEXT[scans[0]["event"] if scans else None]


def add_scan(conn, no: str, event: str, station: str, when: datetime | None, by: str) -> None:
    now = clock.tick(conn)
    conn.execute("SELECT 1 FROM ops.parcels WHERE tracking_no=%s FOR UPDATE", (no,))
    p = parcel(conn, no)
    allowed = next_events(p["scans"], p["status"])
    if event not in allowed:
        hint = " or ".join(EVENT_TEXT[e] for e in allowed)
        raise ApiError("invalid_input", "This scan does not fit the order of the scans.", {"event": f"The next scan can only be: {hint}." if hint else "This parcel can have no more scans."})
    at = when.replace(tzinfo=clock.INDIA) if when and when.tzinfo is None else when or now
    since = p["scans"][0]["event_at"] if p["scans"] else p["booked_at"]
    if at <= since:
        raise ApiError("invalid_input", "This time is not possible.", {"event_at": f"The scan must be later than {since.astimezone(clock.INDIA):%d %B %Y, %H:%M}."})
    if at > now:
        raise ApiError("invalid_input", "This time is not possible.", {"event_at": f"The company time is {now:%d %B %Y, %H:%M}. A scan cannot be later."})
    s = conn.execute("SELECT * FROM ops.stations WHERE station_code=%s AND active", (station,)).fetchone()
    if event in ("ARRIVED_SORT", "DEPARTED_SORT"):
        fits, hint = s and s["kind"] == "sort_centre", "Choose a sort centre for this scan."
    else:
        code, name = (p["origin_station"], p["origin_name"]) if event == "PICKED_UP" else (p["dest_station"], p["dest_name"])
        fits, hint = s and station == code, f"This scan can only happen at {name}."
    if not fits:
        raise ApiError("invalid_input", "This station does not fit the scan.", {"station": hint})
    conn.execute("""INSERT INTO ops.scans (tracking_no,station_code,event_type,event_at,received_at,batch_id,recorded_by) VALUES (%s,%s,%s,%s,%s,'by hand',%s)""",
                 (no, station, event, at, now, by))
    # The simulator must not send this scan, or an earlier one, a second time.
    done = ORDER if event == "DELIVERED" else [e for e in ORDER if e != "DELIVERY_FAILED"][:[e for e in ORDER if e != "DELIVERY_FAILED"].index("OUT_FOR_DELIVERY" if event == "DELIVERY_FAILED" else event) + 1]
    conn.execute("DELETE FROM app.planned_scans WHERE tracking_no=%s AND event_type = ANY(%s)", (no, done))
    conn.execute(STATUS_SQL, ([no],))


# ---- stations and services

def station_list(conn) -> list[dict]:
    called = stations.final_codes(conn)
    rows = conn.execute("""SELECT s.station_code AS code, s.name, s.city, s.region, s.kind, s.active, to_char(s.opens,'HH24:MI') AS opens, to_char(s.closes,'HH24:MI') AS closes,
        COALESCE(r.n,0) AS last_day, COALESCE(r.late,0) AS late FROM ops.stations s LEFT JOIN (SELECT delivery_station, count(*) AS n, count(*) FILTER (WHERE NOT on_time) AS late
        FROM pipeline.delivery_results WHERE promise_date=(SELECT max(day) FROM pipeline.daily_on_time) GROUP BY 1) r ON r.delivery_station=s.station_code
        ORDER BY s.active DESC, s.city, s.name""").fetchall()
    return [{**r, "merged_into": called.get(r["code"])} for r in rows]


def station(conn, code: str) -> dict:
    s = next((r for r in station_list(conn) if r["code"] == code), None)
    if not s:
        raise ApiError("not_found", "We have no station with this code.")
    s["address"] = conn.execute("SELECT address FROM ops.stations WHERE station_code=%s", (code,)).fetchone()["address"]
    s["merged_from"] = [r["old_code"] for r in conn.execute("SELECT old_code FROM ops.station_merges WHERE new_code=%s ORDER BY old_code", (code,))]
    s["times_from"] = stations.promise_code(conn, code)
    s["promised_times"] = conn.execute("""SELECT v.service_code AS service, v.name, to_char(d.promised_time,'HH24:MI') AS time FROM ops.delivery_promises d JOIN ops.services v USING (service_code)
        WHERE d.station_code=%s ORDER BY v.base_paise DESC""", (s["times_from"],)).fetchall()
    s["volume"] = conn.execute("""SELECT promise_date AS day, count(*) AS parcels, count(*) FILTER (WHERE NOT on_time) AS late FROM pipeline.delivery_results
        WHERE delivery_station=%s GROUP BY 1 ORDER BY 1 DESC LIMIT 14""", (code,)).fetchall()
    return s


def change_station(conn, code: str, opens, closes, times: dict, by: str) -> None:
    at = clock.tick(conn)
    s = conn.execute("SELECT * FROM ops.stations WHERE station_code=%s", (code,)).fetchone()
    if not s:
        raise ApiError("not_found", "We have no station with this code.")
    if not s["active"]:
        raise ApiError("conflict", "This station is closed and cannot be changed.")
    o, c = opens or s["opens"], closes or s["closes"]
    if o >= c:
        raise ApiError("invalid_input", "Please check the marked fields.", {"closes": "The station must close after it opens."})
    for field, old, new in (("opens", s["opens"], o), ("closes", s["closes"], c)):
        if old != new:
            old, new = f"{old:%H:%M}", f"{new:%H:%M}"
            conn.execute(f"UPDATE ops.stations SET {field}=%s WHERE station_code=%s", (new, code))  # field is one of the two words above
            remember(conn, field, code, old, new, by, at)
            log_change(conn, "station", code, f"{s['name']} now {field} at {new}", old, new, by, at)
    keeps = stations.promise_code(conn, code)
    known = {r["service_code"]: r for r in conn.execute("SELECT d.*, v.name FROM ops.delivery_promises d JOIN ops.services v USING (service_code) WHERE d.station_code=%s", (keeps,))}
    for service, new in times.items():
        if service not in known:
            raise ApiError("invalid_input", "Please check the marked fields.", {f"promised_times.{service}": "This station has no promised time for this service."})
        old, new = f"{known[service]['promised_time']:%H:%M}", f"{new:%H:%M}"
        if old != new:
            conn.execute("UPDATE ops.delivery_promises SET promised_time=%s WHERE station_code=%s AND service_code=%s", (new, keeps, service))
            remember(conn, "promised_time", f"{keeps} {service}", old, new, by, at)
            log_change(conn, "station", code, f"{s['name']}: {known[service]['name']} is now promised by {new}", old, new, by, at)


FIELDS = {"base_paise": "base price", "per_500g_paise": "price for each extra 500 g", "days": "days"}


def change_service(conn, code: str, new: dict, by: str) -> None:
    at = clock.tick(conn)
    s = conn.execute("SELECT * FROM ops.services WHERE service_code=%s", (code,)).fetchone()
    if not s:
        raise ApiError("not_found", "This service does not exist.")
    for field, value in new.items():
        if value is None or value == s[field]:
            continue
        show = str if field == "days" else rupees
        conn.execute(f"UPDATE ops.services SET {field}=%s WHERE service_code=%s", (value, code))  # field comes from the fixed list in the API model
        remember(conn, field, code, str(s[field]), str(value), by, at)
        log_change(conn, "service", code, f"{s['name']}: {FIELDS[field]} is now {show(value)}", show(s[field]), show(value), by, at)


# ---- pipeline

RUN = """r.run_id AS id, r.business_date, r.trigger, r.status, r.requested_by, r.requested_at,
         (extract(epoch FROM r.finished_at - r.started_at) * 1000)::int AS duration_ms"""


def run_details(conn, run_id: int) -> dict:
    r = conn.execute(f"SELECT {RUN} FROM pipeline.runs r WHERE run_id=%s", (run_id,)).fetchone()
    if not r:
        raise ApiError("not_found", "This run does not exist.")
    r["steps"] = conn.execute("""SELECT s.step, s.position, x.version, COALESCE(x.status, 'waiting') AS status, x.rows_out, x.duration_ms, COALESCE(x.log_text,'') AS log
        FROM pipeline.steps s LEFT JOIN pipeline.step_runs x ON x.step=s.step AND x.run_id=%s ORDER BY s.position""", (run_id,)).fetchall()
    r["published"] = conn.execute("""SELECT day, parcels, on_time, late, on_time_pct::float AS on_time_pct FROM pipeline.published_results WHERE run_id=%s ORDER BY day DESC LIMIT 1""", (run_id,)).fetchone()
    return r


def runs(conn, page: int) -> dict:
    total = conn.execute("SELECT count(*) AS n FROM pipeline.runs").fetchone()["n"]
    rows = conn.execute(f"SELECT {RUN} FROM pipeline.runs r ORDER BY run_id DESC LIMIT 20 OFFSET %s", ((page - 1) * 20,)).fetchall()
    return {"total": total, "page": page, "pages": max(1, -(-total // 20)), "rows": rows}


def pipeline(conn) -> dict:
    last = conn.execute("SELECT max(run_id) AS id FROM pipeline.runs").fetchone()["id"]
    return {"steps": conn.execute("""SELECT s.step, s.position, s.purpose, v.version, v.summary, v.deployed_by, v.deployed_at FROM pipeline.steps s
        JOIN LATERAL (SELECT * FROM pipeline.step_versions v WHERE v.step=s.step ORDER BY version DESC LIMIT 1) v ON true ORDER BY s.position""").fetchall(),
        "last_run": run_details(conn, last) if last else None}


def step(conn, name: str) -> dict:
    s = conn.execute("SELECT step, position, purpose FROM pipeline.steps WHERE step=%s", (name,)).fetchone()
    if not s:
        raise ApiError("not_found", "This step does not exist.")
    s["versions"] = conn.execute("SELECT version, sql_text, sha256, summary, deployed_by, deployed_at FROM pipeline.step_versions WHERE step=%s ORDER BY version DESC", (name,)).fetchall()
    s["drafts"] = conn.execute("SELECT draft_id AS id, title, sql_text, author, updated_at FROM app.step_drafts WHERE step=%s ORDER BY updated_at DESC", (name,)).fetchall()
    return s


def save_draft(conn, by: str, title: str, sql_text: str, step_name: str | None = None, draft_id: int | None = None) -> dict:
    at = clock.tick(conn)
    if draft_id is None:
        step(conn, step_name)
        return conn.execute("INSERT INTO app.step_drafts (step,title,sql_text,author,updated_at) VALUES (%s,%s,%s,%s,%s) RETURNING draft_id AS id", (step_name, title, sql_text, by, at)).fetchone()
    row = conn.execute("UPDATE app.step_drafts SET title=%s, sql_text=%s, author=%s, updated_at=%s WHERE draft_id=%s RETURNING draft_id AS id", (title, sql_text, by, at, draft_id)).fetchone()
    if not row:
        raise ApiError("not_found", "This draft does not exist any more.")
    return row


# ---- changes and messages

def changes(conn, area: str | None, by: str | None, date_from: date | None, date_to: date | None, q: str | None, page: int) -> dict:
    where = """(%(area)s::text IS NULL OR area=%(area)s) AND (%(by)s::text IS NULL OR changed_by=%(by)s)
        AND (%(a)s::date IS NULL OR (changed_at AT TIME ZONE 'Asia/Kolkata')::date >= %(a)s) AND (%(b)s::date IS NULL OR (changed_at AT TIME ZONE 'Asia/Kolkata')::date <= %(b)s)
        AND (%(q)s::text IS NULL OR strpos(lower(target || ' ' || summary || ' ' || change_id), lower(%(q)s)) > 0)"""
    v = {"area": area or None, "by": by or None, "a": date_from, "b": date_to, "q": (q or "").strip() or None, "skip": (page - 1) * PAGE}
    total = conn.execute(f"SELECT count(*) AS n FROM ops.change_log WHERE {where}", v).fetchone()["n"]
    rows = conn.execute(f"""SELECT change_id AS id, area, target, summary, before_value AS before, after_value AS after, changed_by, changed_at
        FROM ops.change_log WHERE {where} ORDER BY changed_at DESC, change_id DESC LIMIT {PAGE} OFFSET %(skip)s""", v).fetchall()
    people = [r["changed_by"] for r in conn.execute("SELECT DISTINCT changed_by FROM ops.change_log ORDER BY 1")]
    return {"total": total, "page": page, "pages": max(1, -(-total // PAGE)), "rows": rows, "people": people}


def messages(conn) -> list[dict]:
    return conn.execute("SELECT * FROM app.help_requests ORDER BY answered_at IS NOT NULL, created_at DESC LIMIT 200").fetchall()


def answer_message(conn, message_id: int, answered: bool, by: str) -> None:
    at = clock.tick(conn)
    if not conn.execute("UPDATE app.help_requests SET answered_by=%s, answered_at=%s WHERE id=%s RETURNING id",
                        (by if answered else None, at if answered else None, message_id)).fetchone():
        raise ApiError("not_found", "This message does not exist.")
