"""Synthetic parcels. The same booking date always gives the same parcels."""
from datetime import date, datetime, time, timedelta
from random import Random

from ..clock import INDIA
from .pricing import price_parts, zone_paise

PER_DAY = 1200
SHARE = {"SUNRISE": 0.25, "DAY": 0.40, "SAVER": 0.35}
FIRST = ("Aarthi Karthik Divya Vignesh Lakshmi Suresh Kavya Rahul Priya Imran Anjali Joseph Nisha Rohan Fathima "
         "Ganesh Sneha Arjun Deepa Manoj Revathi Sanjay Pooja Naveen Shreya Yusuf Malini Harish Tara Dinesh").split()
LAST = ("Raman Iyer Pillai Reddy Menon Kulkarni Shah Das Thomas Rao Selvam Patel Bose Nayak Sheikh Mathew "
        "Verma Krishnan Joshi Fernandes Murugan Gupta Hegde Khan").split()
CONTENTS = ["Clothes", "Books and papers", "Food that keeps", "Household items", "Electronics", "Gifts", "Spare parts"]
REF_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def at(day: date, t: time) -> datetime:
    return datetime.combine(day, t, INDIA)


def new_reference(rng) -> str:
    return "TD" + "".join(rng.choice(REF_LETTERS) for _ in range(8))


def plan_scans(rng: Random, tn: str, service: str, origin: str, dest: str, sort: str,
               booked: date, promise: date, promised: time) -> list[tuple]:
    """The whole way of one parcel: (tracking_no, station, event, event_at, received_at, batch)."""
    # The share of late parcels belongs to the promised day, so it is the same for all its services.
    late_share = Random(f"tadam-late-{promise}").uniform(0.025, 0.045)
    due = at(promise, promised)
    if rng.random() < late_share:
        done = due + timedelta(minutes=rng.randint(5, 100))
    else:
        start = at(promise, time(7, 30) if service == "SUNRISE" else time(9, 0))
        done = start + timedelta(seconds=rng.randint(0, int((due - start).total_seconds()) - 120))
    out = max(at(promise, time(6, 30)), done - timedelta(minutes=rng.randint(30, 150)))
    events = [(origin, "PICKED_UP", at(booked, time(17))), (sort, "ARRIVED_SORT", at(booked, time(21))),
              (sort, "DEPARTED_SORT", at(promise, time(2))), (dest, "ARRIVED_STATION", at(promise, time(5, 30))),
              (dest, "OUT_FOR_DELIVERY", out), (dest, "DELIVERED", done)]
    rows = []
    for station, event, when in events:
        got = when + timedelta(seconds=rng.randint(1, 90))
        batch = f"{station}-{when:%Y%m%d-%H}"
        rows.append((tn, station, event, when, got, batch))
        if rng.random() < 0.01:  # the scanner sends the same scan again
            rows.append((tn, station, event, when, got + timedelta(minutes=20), batch))
    return rows


def parcels_for(booked: date, first_no: int, stations: list[dict], services: dict[str, dict],
                promises: dict[tuple[str, str], time], sort_for: dict[str, str], now_called: dict[str, str] | None = None):
    """All parcels booked on one date. Returns (parcels, bookings, scans) as rows for COPY.

    `stations` are always the stations of the first day, so a merge does not change which parcels exist.
    `now_called` gives the code that a closed station's parcels use today.
    """
    called = now_called or {}
    rng = Random(f"tadam-{booked}")
    parcels, bookings, scans = [], [], []
    no = first_no
    todo = []
    for code, share in SHARE.items():
        todo += [code] * round(PER_DAY * share * rng.uniform(0.95, 1.05))
    rng.shuffle(todo)
    for code in todo:
        svc = services[code]
        origin, dest = rng.sample(stations, 2)
        weight = min(30000, max(100, round(rng.lognormvariate(7.0, 0.85) / 100) * 100))
        price = price_parts(svc["base_paise"], svc["per_500g_paise"], weight,
                            zone_paise(origin["city"], origin["region"], dest["city"], dest["region"]))["total_paise"]
        promise = booked + timedelta(days=svc["days"])
        start, end = (called.get(s["station_code"], s["station_code"]) for s in (origin, dest))
        tn = f"TDM{no:09d}"
        no += 1
        when = at(booked, time(8)) + timedelta(minutes=rng.randint(0, 520))
        parcels.append((tn, code, start, end, weight, price, when, promise,
                        "booked", "generated"))
        people = [(f"{rng.choice(FIRST)} {rng.choice(LAST)}", f"90000{rng.randint(0, 99999):05d}", s["address"])
                  for s in (origin, dest)]
        bookings.append((tn, new_reference(rng), f"generated-{tn}", *people[0], *people[1],
                         rng.choice(CONTENTS), None))
        scans += plan_scans(rng, tn, code, start, end, sort_for[dest["region"]], booked, promise, promises[(end, code)])
    return parcels, bookings, scans


def rows_as_text(rows: list[tuple]) -> str:
    """Rows in PostgreSQL's COPY text format. Building one text is much faster than writing row by row."""
    def cell(v) -> str:
        if v is None:
            return "\\N"
        return str(v).replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n")
    return "".join("\t".join(map(cell, row)) + "\n" for row in rows)


def copy(conn, table: str, columns: str, rows: list[tuple]) -> None:
    with conn.cursor().copy(f"COPY {table} ({columns}) FROM STDIN") as out:
        for i in range(0, len(rows), 20_000):
            out.write(rows_as_text(rows[i:i + 20_000]))


PARCEL_COLUMNS = "tracking_no,service_code,origin_station,dest_station,weight_g,price_paise,booked_at,promise_date,status,source"
BOOKING_COLUMNS = ("tracking_no,booking_ref,request_key,sender_name,sender_phone,sender_address,"
                   "receiver_name,receiver_phone,receiver_address,contents,note")
SCAN_COLUMNS = "tracking_no,station_code,event_type,event_at,received_at,batch_id"
