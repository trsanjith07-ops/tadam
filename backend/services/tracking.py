"""What the public may see of a parcel: cities, scans and the pipeline's result. Never people."""
import re

TRACKING_NO = re.compile(r"^TDM\d{9}$")
EVENT_TEXT = {"PICKED_UP": "Picked up", "ARRIVED_SORT": "Arrived at the sort centre", "DEPARTED_SORT": "Left the sort centre",
              "ARRIVED_STATION": "Arrived at the delivery station", "OUT_FOR_DELIVERY": "Out for delivery",
              "DELIVERED": "Delivered", "DELIVERY_FAILED": "Delivery was not possible"}


def clean_number(raw: str) -> str:
    return re.sub(r"[\s-]", "", raw).upper()


def track_many(conn, numbers: list[str]) -> dict[str, dict]:
    known = [n for n in numbers if TRACKING_NO.match(n)]
    parcels = conn.execute(
        """SELECT p.tracking_no, p.status, p.weight_g, p.promise_date, p.booked_at, s.service_code, s.name AS service_name,
                  o.city AS from_city, d.city AS to_city, d.name AS to_station,
                  COALESCE(r.promised_time, pr.promised_time) AS promised_time, r.on_time,
                  (SELECT max(finished_at) FROM pipeline.runs WHERE status='success') AS calculated_at
           FROM ops.parcels p JOIN ops.services s USING (service_code)
           JOIN ops.stations o ON o.station_code = p.origin_station JOIN ops.stations d ON d.station_code = p.dest_station
           LEFT JOIN pipeline.delivery_results r ON r.tracking_no = p.tracking_no
           LEFT JOIN ops.station_code_map m ON m.new_code = p.dest_station
           LEFT JOIN ops.delivery_promises pr ON pr.station_code = COALESCE(m.old_code, p.dest_station) AND pr.service_code = p.service_code
           WHERE p.tracking_no = ANY(%s)""", (known,)).fetchall()
    scans: dict[str, list] = {}
    for s in conn.execute(
            """SELECT * FROM (SELECT DISTINCT ON (s.tracking_no, s.event_type, s.event_at) s.tracking_no, s.event_type, s.event_at,
                      CASE WHEN st.kind='sort_centre' THEN st.name ELSE st.name || ', ' || st.city END AS place
               FROM ops.scans s JOIN ops.stations st USING (station_code) WHERE s.tracking_no = ANY(%s)
               ORDER BY s.tracking_no, s.event_type, s.event_at, s.received_at) x ORDER BY event_at DESC""", (known,)):
        scans.setdefault(s["tracking_no"], []).append(
            {"event": s["event_type"], "text": EVENT_TEXT[s["event_type"]], "place": s["place"], "at": s["event_at"]})
    result = {}
    for p in parcels:
        confirmed = p["on_time"] is not None
        result[p["tracking_no"]] = {
            "tracking_no": p["tracking_no"], "status": p["status"],
            "service": {"code": p["service_code"], "name": p["service_name"]},
            "from_city": p["from_city"], "to_city": p["to_city"], "weight_g": p["weight_g"], "booked_at": p["booked_at"],
            "promise_date": p["promise_date"], "promised_time": f"{p['promised_time']:%H:%M}" if p["promised_time"] else None,
            "result": {"on_time": p["on_time"], "confirmed": confirmed, "calculated_at": p["calculated_at"] if confirmed else None},
            "scans": scans.get(p["tracking_no"], [])}
    return result
