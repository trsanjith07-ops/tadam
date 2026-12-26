"""Eight weeks of ordinary changes before the first day of the demo. Each one is also in the stored history."""
import hashlib
from datetime import date, datetime, time, timedelta

from ..clock import INDIA
from .changes import log_change, remember

START = datetime(2026, 10, 26, 11, 0, tzinfo=INDIA)
MEERA, ARUN, FARAH = "Meera Nair", "Arun Prakash", "Farah Khan"

NOTE_1 = "-- Scanners send a scan again when the connection drops.\n"
NOTE_2 = "-- One row for each parcel and event. The copy that arrived first is kept.\n"
NOTE_3 = "-- One row for each promised day.\n"

# (date, who, kind, item, field, old, new)
CHANGES = [
    (date(2026, 11, 9), FARAH, "role", "arun@tadam.example", None, "operations", "engineer"),
    (date(2026, 11, 10), MEERA, "hours", "ANN", "closes", "20:00", "21:00"),
    (date(2026, 11, 12), ARUN, "step", "clean_scans", "Added a comment about repeated scans", None, NOTE_1),
    (date(2026, 11, 20), FARAH, "price", "SAVER", "base_paise", "5500", "5900"),
    (date(2026, 11, 23), MEERA, "hours", "KOR", "opens", "08:30", "08:00"),
    (date(2026, 11, 27), MEERA, "help", "pack-a-parcel", None, "How do I pack my parcel?", "How should I pack my parcel?"),
    (date(2026, 12, 1), MEERA, "hours", "KUK", "closes", "20:00", "20:30"),
    (date(2026, 12, 3), ARUN, "step", "daily_on_time", "Added a comment", None, NOTE_3),
    (date(2026, 12, 7), FARAH, "price", "DAY", "per_500g_paise", "1700", "1800"),
    (date(2026, 12, 11), MEERA, "hours", "KTH", "opens", "08:00", "08:30"),
    (date(2026, 12, 15), MEERA, "help", "nobody-at-home", None, "What happens if nobody is home?", "What if nobody is at home?"),
    (date(2026, 12, 18), MEERA, "hours", "OKH", "closes", "20:00", "20:30"),
    (date(2026, 12, 22), FARAH, "price", "SUNRISE", "base_paise", "15500", "15900"),
    (date(2026, 12, 29), MEERA, "hours", "KKN", "closes", "20:00", "19:30"),
    (date(2027, 1, 2), ARUN, "step", "clean_scans", "Made the comment clearer", NOTE_1, NOTE_2),
]


def services_on(services: dict[str, dict], day: date) -> dict[str, dict]:
    """The prices in force for parcels booked on this day. A change is made in the evening, after the bookings."""
    out = {k: dict(v) for k, v in services.items()}
    for when, _, kind, item, field, old, _ in reversed(CHANGES):
        if kind == "price" and day <= when:
            out[item][field] = int(old)
    return out


def rupees(paise: str) -> str:
    return f"₹{int(paise) / 100:g}"


def write_history(conn, models: dict[str, str]) -> None:
    """First values, then every change in order. The last value of each setting is the one in use."""
    first: dict[tuple[str, str], str] = {}
    for s in conn.execute("SELECT station_code, to_char(opens,'HH24:MI') AS opens, to_char(closes,'HH24:MI') AS closes FROM ops.stations").fetchall():
        first["opens", s["station_code"]], first["closes", s["station_code"]] = s["opens"], s["closes"]
    for s in conn.execute("SELECT * FROM ops.services").fetchall():
        first["base_paise", s["service_code"]], first["per_500g_paise", s["service_code"]] = str(s["base_paise"]), str(s["per_500g_paise"])
        first["days", s["service_code"]] = str(s["days"])
    for p in conn.execute("SELECT station_code, service_code, to_char(promised_time,'HH24:MI') AS t FROM ops.delivery_promises").fetchall():
        first["promised_time", f"{p['station_code']} {p['service_code']}"] = p["t"]
    names = {s["station_code"]: s["name"] for s in conn.execute("SELECT station_code, name FROM ops.stations").fetchall()}
    names |= {s["service_code"]: s["name"] for s in conn.execute("SELECT service_code, name FROM ops.services").fetchall()}
    for _, _, kind, item, field, old, _ in reversed(CHANGES):
        if kind in ("hours", "price"):
            first[field, item] = old
        elif kind in ("help", "role"):
            first["help title" if kind == "help" else "role", item] = old
    for (setting, item), value in first.items():
        remember(conn, setting, item, None, value, "setup", START)

    def version(step: str, sql: str, summary: str, by: str, at: datetime) -> int:
        return conn.execute("""INSERT INTO pipeline.step_versions SELECT %s, COALESCE(max(version),0)+1, %s, %s, %s, %s, %s
                               FROM pipeline.step_versions WHERE step=%s RETURNING version""",
                            (step, sql, hashlib.sha256(sql.encode()).hexdigest(), summary, by, at, step)).fetchone()["version"]
    for step, sql in models.items():
        version(step, sql, "First version", ARUN, START)
    for n, (day, by, kind, item, field, old, new) in enumerate(CHANGES):
        at = datetime.combine(day, time(22, 6 + n * 7 % 40), INDIA)
        if kind == "hours":
            remember(conn, field, item, old, new, by, at)
            log_change(conn, "station", item, f"{names[item]} now {field} at {new}", old, new, by, at)
        elif kind == "price":
            remember(conn, field, item, old, new, by, at)
            what = "base price" if field == "base_paise" else "price for each extra 500 g"
            log_change(conn, "service", item, f"{names[item]}: {what} is now {rupees(new)}", rupees(old), rupees(new), by, at)
        elif kind == "help":
            remember(conn, "help title", item, old, new, by, at)
            log_change(conn, "setting", f"help article {item}", "Changed the title of a help article", old, new, by, at)
        elif kind == "role":
            remember(conn, "role", item, old, new, by, at)
            log_change(conn, "user", item, f"Role of Arun Prakash is now {new}", old, new, by, at)
        else:
            v = version(item, new + models[item], field, by, at)
            log_change(conn, "pipeline", item, f"{field} (version {v})", f"version {v - 1}", f"version {v}", by, at)
