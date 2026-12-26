"""Which station a code means today, and which promised times it has."""
import re

from .. import clock
from ..errors import ApiError
from .changes import log_change, remember


def final_codes(conn) -> dict[str, str]:
    """Closed station -> the station that took over, followed to the end."""
    step = {r["old_code"]: r["new_code"] for r in conn.execute("SELECT old_code, new_code FROM ops.station_merges")}

    def end(code: str) -> str:
        while code in step:
            code = step[code]
        return code
    return {old: end(old) for old in step}


def promise_code(conn, code: str) -> str:
    """The code that holds the promised times: a merged station keeps those of its first old code."""
    row = conn.execute("SELECT old_code FROM ops.station_code_map WHERE new_code=%s", (code,)).fetchone()
    return row["old_code"] if row else code


def promises(conn) -> dict[tuple[str, str], object]:
    """(station, service) -> promised time, for every active station."""
    return {(r["station_code"], r["service_code"]): r["promised_time"] for r in conn.execute(
        """SELECT s.station_code, p.service_code, p.promised_time FROM ops.stations s
           LEFT JOIN ops.station_code_map m ON m.new_code = s.station_code
           JOIN ops.delivery_promises p ON p.station_code = COALESCE(m.old_code, s.station_code) WHERE s.active""")}


def sort_centres(conn) -> dict[str, str]:
    codes = {r["region"]: r["station_code"] for r in conn.execute("SELECT region, station_code FROM ops.stations WHERE kind='sort_centre' AND active")}
    return {"South": codes["South"], "West": codes["West"], "North": codes["West"]}


def merge_plan(conn, first: str, second: str) -> dict:
    """What a merge would change. Raises if the two stations cannot be merged."""
    rows = {r["station_code"]: r for r in conn.execute("SELECT * FROM ops.stations WHERE station_code IN (%s,%s)", (first, second))}
    if first == second:
        raise ApiError("invalid_input", "Choose two different stations.", {"second": "Choose a different station."})
    wrong = {k: "Choose an active station." for k, c in (("first", first), ("second", second))
             if c not in rows or not rows[c]["active"] or rows[c]["kind"] != "station"}
    if wrong:
        raise ApiError("invalid_input", "Only two active stations can be merged.", wrong)
    a, b = rows[first], rows[second]
    if a["city"] != b["city"]:
        raise ApiError("invalid_input", f"{a['name']} is in {a['city']} and {b['name']} is in {b['city']}. Only stations in the same city can be merged.",
                       {"second": "Choose a station in the same city."})
    known = promises(conn)
    times = {c: {s: t for (code, s), t in known.items() if code == c} for c in (first, second)}
    if times[first] != times[second]:
        raise ApiError("invalid_input", "These stations have different promised times. Make them equal before the merge.",
                       {"second": "The promised times are different."})
    waiting = conn.execute("SELECT count(*) AS n FROM ops.parcels WHERE dest_station IN (%s,%s) AND status NOT IN ('delivered','cancelled')",
                           (first, second)).fetchone()["n"]
    volume = conn.execute("SELECT count(*) AS n FROM ops.parcels WHERE dest_station IN (%s,%s) AND promise_date = (SELECT business_date FROM app.company_clock)",
                          (first, second)).fetchone()["n"]
    return {"first": a, "second": b, "city": a["city"], "opens": min(a["opens"], b["opens"]), "closes": max(a["closes"], b["closes"]),
            "promised_times": {s: f"{t:%H:%M}" for s, t in times[first].items()}, "parcels_on_the_way": waiting, "parcels_last_day": volume}


def merge(conn, first: str, second: str, new_code: str, new_name: str, by: str) -> dict:
    at = clock.tick(conn)  # also makes two merges wait for each other
    plan = merge_plan(conn, first, second)
    if not re.fullmatch(r"[A-Z]{3}", new_code):
        raise ApiError("invalid_input", "Please check the marked fields.", {"new_code": "Use exactly 3 capital letters."})
    if conn.execute("SELECT 1 FROM ops.stations WHERE station_code=%s", (new_code,)).fetchone():
        raise ApiError("invalid_input", "Please check the marked fields.", {"new_code": "This code was used before. Choose a new one."})
    a, b = plan["first"], plan["second"]
    conn.execute("""INSERT INTO ops.stations (station_code,name,city,region,kind,address,opens,closes,map_x,map_y)
                    VALUES (%s,%s,%s,%s,'station',%s,%s,%s,%s,%s)""",
                 (new_code, new_name, a["city"], a["region"], f"{new_name}, {a['city']}", plan["opens"], plan["closes"],
                  (a["map_x"] + b["map_x"]) // 2, (a["map_y"] + b["map_y"]) // 2))
    old = [first, second]
    conn.execute("UPDATE ops.stations SET active=false WHERE station_code = ANY(%s)", (old,))
    conn.execute("INSERT INTO ops.station_code_map VALUES (%s,%s,%s)", (new_code, promise_code(conn, first), at))
    conn.execute("INSERT INTO ops.station_merges SELECT unnest(%s::text[]), %s, %s", (old, new_code, at))
    conn.execute("UPDATE app.planned_scans SET station_code=%s WHERE station_code = ANY(%s)", (new_code, old))
    conn.execute("UPDATE ops.parcels SET dest_station=%s WHERE dest_station = ANY(%s) AND status NOT IN ('delivered','cancelled')", (new_code, old))
    conn.execute("UPDATE ops.parcels SET origin_station=%s WHERE origin_station = ANY(%s) AND status='booked'", (new_code, old))
    remember(conn, "opens", new_code, None, f"{plan['opens']:%H:%M}", by, at)
    remember(conn, "closes", new_code, None, f"{plan['closes']:%H:%M}", by, at)
    change = log_change(conn, "station", new_code, f"Merged {a['name']} ({first}) and {b['name']} ({second}) into {new_name} ({new_code})",
                        f"{first}, {second}", new_code, by, at)
    return {"code": new_code, "name": new_name, "change_id": change}
