"""Company, services, stations, prices, help requests and health."""
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from .. import clock
from ..db import connection
from ..errors import ApiError
from ..security import limit_lookups
from ..services.pricing import price_parts, zone_paise

router = APIRouter()


def _filled(v: str) -> str:
    if not v.strip():
        raise ValueError("Please fill in this field.")
    return v.strip()


Text = Annotated[str, AfterValidator(_filled)]


@router.get("/company")
def company():
    with connection() as c:
        date = clock.business_date(c)
        day = c.execute("SELECT day, parcels, on_time, late, on_time_pct::float AS on_time_pct "
                        "FROM pipeline.daily_on_time ORDER BY day DESC LIMIT 1").fetchone()
        n = c.execute("SELECT count(*) AS n FROM ops.stations WHERE active AND kind='station'").fetchone()["n"]
    return {"business_date": date, "last_day": day, "active_stations": n}


@router.get("/services")
def services():
    with connection() as c:
        return c.execute("""SELECT s.service_code AS code, s.name, s.days, s.base_paise, s.per_500g_paise,
            to_char(mode() WITHIN GROUP (ORDER BY p.promised_time), 'HH24:MI') AS promised_time
            FROM ops.services s JOIN ops.delivery_promises p USING (service_code)
            JOIN ops.stations st ON st.station_code = p.station_code AND (st.active OR EXISTS
                (SELECT 1 FROM ops.station_code_map m WHERE m.old_code = st.station_code))
            GROUP BY s.service_code ORDER BY s.base_paise DESC""").fetchall()


@router.get("/stations")
def stations(city: str | None = None):
    with connection() as c:
        return c.execute("""SELECT station_code AS code, name, city, region, kind, address, to_char(opens,'HH24:MI') AS opens,
            to_char(closes,'HH24:MI') AS closes, map_x, map_y FROM ops.stations
            WHERE active AND (%(c)s::text IS NULL OR lower(city) = lower(%(c)s)) ORDER BY city, name""", {"c": city}).fetchall()


class Quote(BaseModel):
    from_station: str
    to_station: str
    weight_g: int = Field(ge=100, le=30000)


@router.post("/quote", dependencies=[Depends(limit_lookups)])
def quote(q: Quote):
    with connection() as c:
        places = {r["station_code"]: r for r in c.execute(
            "SELECT station_code, city, region FROM ops.stations WHERE active AND kind='station' AND station_code = ANY(%s)",
            ([q.from_station, q.to_station],))}
        wrong = {k: "Choose a station from the list." for k in ("from_station", "to_station") if getattr(q, k) not in places}
        if q.from_station == q.to_station:
            wrong["to_station"] = "Choose a different station from the one you send from."
        if wrong:
            raise ApiError("invalid_input", "Please check the marked fields.", wrong)
        a, b = places[q.from_station], places[q.to_station]
        zone = zone_paise(a["city"], a["region"], b["city"], b["region"])
        rows = c.execute("""SELECT s.*, to_char(p.promised_time,'HH24:MI') AS promised_time,
              ((SELECT business_date FROM app.company_clock) + 1 + s.days) AS promise_date
            FROM ops.services s LEFT JOIN ops.station_code_map m ON m.new_code = %(d)s
            JOIN ops.delivery_promises p ON p.service_code = s.service_code AND p.station_code = COALESCE(m.old_code, %(d)s)
            ORDER BY s.base_paise DESC""", {"d": q.to_station}).fetchall()
    return [{"code": r["service_code"], "name": r["name"], "promise_date": r["promise_date"], "promised_time": r["promised_time"],
             "price": price_parts(r["base_paise"], r["per_500g_paise"], q.weight_g, zone)} for r in rows]


class HelpRequest(BaseModel):
    model_config = ConfigDict(str_max_length=2000)
    name: Text
    contact: Text
    topic: Text
    tracking_no: str | None = None
    message: Text


@router.post("/help-requests", status_code=201, dependencies=[Depends(limit_lookups)])
def help_request(h: HelpRequest):
    with connection() as c:
        c.execute("INSERT INTO app.help_requests (name,contact,topic,tracking_no,message,created_at) VALUES (%s,%s,%s,%s,%s,%s)",
                  (h.name, h.contact, h.topic, h.tracking_no or None, h.message, clock.tick(c)))
    return {"saved": True}


@router.get("/health")
def health():
    with connection() as c:
        c.execute("SELECT 1")
    return {"site": "ok", "database": "ok"}
