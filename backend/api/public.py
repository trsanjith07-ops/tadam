"""Company, services, stations, prices, help requests and health."""
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import AfterValidator, BaseModel, ConfigDict

from .. import clock
from ..db import connection
from ..errors import ApiError
from ..security import limit_lookups
from ..services import stations as station_service

router = APIRouter()


def filled(v: str) -> str:
    if not v.strip():
        raise ValueError("Please fill in this field.")
    return v.strip()


Text = Annotated[str, AfterValidator(filled)]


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


@router.get("/stations/{code}")
def station(code: str):
    with connection() as c:
        s = c.execute("""SELECT station_code AS code, name, city, region, kind, address, to_char(opens,'HH24:MI') AS opens,
            to_char(closes,'HH24:MI') AS closes, map_x, map_y, active FROM ops.stations WHERE station_code=%s""", (code.upper(),)).fetchone()
        if not s:
            raise ApiError("not_found", "We have no station with this code.")
        end = station_service.final_codes(c).get(s["code"])
        s["merged_into"] = c.execute("SELECT station_code AS code, name FROM ops.stations WHERE station_code=%s", (end,)).fetchone() if end else None
        times = station_service.promises(c)
        s["promised_times"] = [{"service": v["name"], "days": v["days"], "time": f"{times[s['code'], v['service_code']]:%H:%M}"}
                               for v in c.execute("SELECT * FROM ops.services ORDER BY base_paise DESC").fetchall() if (s["code"], v["service_code"]) in times]
    return s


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
        worker = c.execute("SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE usename='tadam_pipeline' AND datname=current_database()) AS up").fetchone()["up"]
    return {"site": "ok", "database": "ok", "worker": "ok" if worker else "not running"}
