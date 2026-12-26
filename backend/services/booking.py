"""Bookings made on the website."""
import secrets
from datetime import datetime, timedelta
from random import Random

from .. import clock
from ..errors import ApiError
from . import stations
from .label import code128
from .pricing import price_parts, zone_paise
from .simulator import CONTENTS, new_reference, plan_scans


def quotes(conn, from_station: str, to_station: str, weight_g: int) -> list[dict]:
    """The three services with price and promise. Pickup is on the next company day."""
    places = {r["station_code"]: r for r in conn.execute(
        "SELECT station_code, city, region FROM ops.stations WHERE active AND kind='station' AND station_code = ANY(%s)",
        ([from_station, to_station],))}
    wrong = {k: "Choose a station from the list." for k, v in (("from_station", from_station), ("to_station", to_station)) if v not in places}
    if from_station == to_station:
        wrong["to_station"] = "Choose a different station from the one you send from."
    if wrong:
        raise ApiError("invalid_input", "Please check the marked fields.", wrong)
    a, b = places[from_station], places[to_station]
    zone = zone_paise(a["city"], a["region"], b["city"], b["region"])
    times = stations.promises(conn)
    pickup = clock.business_date(conn) + timedelta(days=1)
    return [{"code": r["service_code"], "name": r["name"], "pickup_date": pickup, "promise_date": pickup + timedelta(days=r["days"]),
             "promised_time": f"{times[to_station, r['service_code']]:%H:%M}",
             "price": price_parts(r["base_paise"], r["per_500g_paise"], weight_g, zone)}
            for r in conn.execute("SELECT * FROM ops.services ORDER BY base_paise DESC").fetchall()]


def summary(conn, request_key: str) -> dict | None:
    return conn.execute("""SELECT p.tracking_no, b.booking_ref, p.price_paise, p.promise_date, p.service_code AS service,
          p.booked_at FROM app.bookings b JOIN ops.parcels p USING (tracking_no) WHERE b.request_key=%s""", (request_key,)).fetchone()


def book(conn, b: dict) -> dict:
    now = clock.tick(conn)  # locks the clock, so a second request with the same key waits here and then finds the booking
    if found := summary(conn, b["request_key"]):
        conn.rollback()
        return found
    offers = {q["code"]: q for q in quotes(conn, b["from_station"], b["to_station"], b["weight_g"])}
    if b["service"] not in offers:
        raise ApiError("invalid_input", "Please check the marked fields.", {"service": "Choose one of the three services."})
    if b["contents"] not in CONTENTS:
        raise ApiError("invalid_input", "Please check the marked fields.", {"contents": "Choose what is in the parcel."})
    offer = offers[b["service"]]
    no = conn.execute("SELECT nextval('ops.website_tracking_no') AS n").fetchone()["n"]
    tn = f"TDM{no:09d}"
    conn.execute("""INSERT INTO ops.parcels (tracking_no,service_code,origin_station,dest_station,weight_g,price_paise,booked_at,promise_date,status,source)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,'booked','website')""",
                 (tn, b["service"], b["from_station"], b["to_station"], b["weight_g"], offer["price"]["total_paise"], now, offer["promise_date"]))
    ref = new_reference(secrets.SystemRandom())
    s, r = b["sender"], b["receiver"]
    conn.execute("""INSERT INTO app.bookings (tracking_no,booking_ref,request_key,sender_name,sender_phone,sender_address,
                      receiver_name,receiver_phone,receiver_address,contents,note) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                 (tn, ref, b["request_key"], s["name"], s["phone"], s["address"], r["name"], r["phone"], r["address"], b["contents"], b.get("note") or None))
    region = conn.execute("SELECT region FROM ops.stations WHERE station_code=%s", (b["to_station"],)).fetchone()["region"]
    promised = datetime.strptime(offer["promised_time"], "%H:%M").time()
    for row in plan_scans(Random(f"tadam-web-{tn}"), tn, b["service"], b["from_station"], b["to_station"],
                          stations.sort_centres(conn)[region], offer["pickup_date"], offer["promise_date"], promised):
        conn.execute("INSERT INTO app.planned_scans (tracking_no,station_code,event_type,event_at,received_at,batch_id) VALUES (%s,%s,%s,%s,%s,%s)", row)
    return summary(conn, b["request_key"])


def with_reference(conn, tracking_no: str, ref: str) -> dict | None:
    return conn.execute("""SELECT p.*, b.*, v.name AS service_name, o.name AS from_name, o.city AS from_city, d.name AS to_name, d.city AS to_city
        FROM ops.parcels p JOIN app.bookings b USING (tracking_no) JOIN ops.services v USING (service_code)
        JOIN ops.stations o ON o.station_code=p.origin_station JOIN ops.stations d ON d.station_code=p.dest_station
        WHERE p.tracking_no=%s AND b.booking_ref=%s""", (tracking_no, ref)).fetchone()


def label(conn, row: dict) -> dict:
    promised = stations.promises(conn).get((row["dest_station"], row["service_code"]))
    return {"tracking_no": row["tracking_no"], "service": {"code": row["service_code"], "name": row["service_name"]},
            "from": {"station": row["from_name"], "city": row["from_city"], "code": row["origin_station"], "name": row["sender_name"]},
            "to": {"station": row["to_name"], "city": row["to_city"], "code": row["dest_station"], "name": row["receiver_name"],
                   "phone": row["receiver_phone"], "address": row["receiver_address"]},
            "weight_g": row["weight_g"], "contents": row["contents"], "note": row["note"], "promise_date": row["promise_date"],
            "promised_time": f"{promised:%H:%M}" if promised else None, "status": row["status"], "bars": code128(row["tracking_no"])}


def cancel(conn, tracking_no: str) -> str:
    clock.tick(conn)
    status = conn.execute("SELECT status FROM ops.parcels WHERE tracking_no=%s FOR UPDATE", (tracking_no,)).fetchone()["status"]
    if status == "cancelled":
        return status
    if status != "booked":
        raise ApiError("conflict", "We have already picked up this parcel, so the booking cannot be cancelled.")
    conn.execute("UPDATE ops.parcels SET status='cancelled' WHERE tracking_no=%s", (tracking_no,))
    conn.execute("DELETE FROM app.planned_scans WHERE tracking_no=%s", (tracking_no,))
    return "cancelled"
