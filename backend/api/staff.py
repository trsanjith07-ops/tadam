"""The staff API (plan, section 8.2). Every path names the roles that may use it."""
import secrets
from datetime import date, datetime, time
from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Depends, Header, Query, Request, Response
from pydantic import AfterValidator, BaseModel, Field

from .. import security
from ..db import connection
from ..errors import ApiError
from ..services import office, people, pipeline, stations
from ..services.day import add_run, close_day
from ..services.tracking import clean_number
from .. import clock
from .public import filled

router = APIRouter(prefix="/staff")
COOKIE = "tadam_staff"
OPS, ENG, ADMIN = "operations", "engineer", "admin"


def staff(*roles: str):
    """A session is always needed, the role when it is named, and the CSRF header for every change."""
    def check(request: Request, tadam_staff: Annotated[str | None, Cookie()] = None, x_csrf_token: Annotated[str | None, Header()] = None) -> dict:
        user = None
        if tadam_staff:
            with connection() as c:
                user = people.who(c, tadam_staff)
        if not user:
            raise ApiError("not_logged_in", "Please log in.")
        if request.method != "GET" and not secrets.compare_digest(x_csrf_token or "", user["csrf_token"]):
            raise ApiError("not_allowed", "This page is out of date. Load it again.")
        if roles and user["role"] not in roles:
            raise ApiError("not_allowed", "Your role cannot do this.")
        return user
    return Depends(check)


Anyone = Annotated[dict, staff()]
Operations = Annotated[dict, staff(OPS, ADMIN)]
Engineer = Annotated[dict, staff(ENG, ADMIN)]
Admin = Annotated[dict, staff(ADMIN)]
Page = Annotated[int, Query(ge=1, le=100_000)]
Short = Annotated[str, Field(max_length=100), AfterValidator(filled)]
Reason = Annotated[str, Field(max_length=200), AfterValidator(filled)]
Sql = Annotated[str, Field(max_length=50_000)]
Code = Annotated[str, Field(max_length=10), AfterValidator(lambda v: v.strip().upper())]


# ---- session

class Login(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


@router.post("/login")
def login(body: Login, request: Request, response: Response):
    keys = [f"login:{request.client.host if request.client else '?'}", f"login:{body.email.strip().lower()}"]
    security._logins.check(keys[0])
    security._unknown.check(keys[1])
    with connection() as c:
        session = people.login(c, body.email, body.password)
    if not session:
        security._logins.hit(keys[0])
        security._unknown.hit(keys[1])
        raise ApiError("not_logged_in", "The email or the password is not right.")
    security._unknown.clear(keys[1])
    response.set_cookie(COOKIE, session.pop("token"), max_age=people.HOURS * 3600, httponly=True, samesite="strict", path="/api")
    return session


@router.post("/logout")
def logout(user: Anyone, response: Response, tadam_staff: Annotated[str | None, Cookie()] = None):
    with connection() as c:
        c.execute("DELETE FROM app.sessions WHERE token_sha256=%s", (people.digest(tadam_staff or ""),))
    response.delete_cookie(COOKIE, path="/api", httponly=True, samesite="strict")
    return {"logged_out": True}


@router.get("/me")
def me(user: Anyone):
    return {k: user[k] for k in ("name", "role", "email", "csrf_token")}


@router.get("/dashboard")
def dashboard(user: Anyone):
    with connection() as c:
        return office.dashboard(c)


# ---- parcels

def filters(q: str | None = None, date_from: date | None = None, date_to: date | None = None, station: str | None = None,
            service: str | None = None, status: str | None = None, late: bool = False) -> dict:
    return {"q": q, "date_from": date_from, "date_to": date_to, "station": station, "service": service, "status": status, "late": late}


Filters = Annotated[dict, Depends(filters)]


@router.get("/parcels")
def parcels(user: Anyone, f: Filters, page: Page = 1):
    with connection() as c:
        return office.parcels(c, f, page)


@router.get("/parcels.csv")
def parcels_csv(user: Anyone, f: Filters):
    with connection() as c:
        text = office.parcels_csv(c, f)
    return Response(text, media_type="text/csv; charset=utf-8", headers={"Content-Disposition": 'attachment; filename="tadam-parcels.csv"'})


@router.get("/parcels/{no}")
def parcel(user: Anyone, no: str):
    with connection() as c:
        return office.parcel(c, clean_number(no))


class NewScan(BaseModel):
    event: str = Field(max_length=30)
    station: Code
    event_at: datetime | None = None


@router.post("/parcels/{no}/scans", status_code=201)
def add_scan(user: Operations, no: str, s: NewScan):
    with connection() as c:
        office.add_scan(c, clean_number(no), s.event, s.station, s.event_at, user["name"])
        return office.parcel(c, clean_number(no))


# ---- stations

@router.get("/stations")
def station_list(user: Anyone):
    with connection() as c:
        return office.station_list(c)


class MergePair(BaseModel):
    first: Code
    second: Code


class Merge(MergePair):
    new_code: str = Field(max_length=10)
    new_name: Short
    confirm: str = Field(max_length=10)


@router.post("/stations/merge/preview")
def merge_preview(user: Operations, m: MergePair):
    with connection() as c:
        plan = stations.merge_plan(c, m.first, m.second)
    for k in ("first", "second"):
        plan[k] = {"code": plan[k]["station_code"], "name": plan[k]["name"]}
    return plan | {"opens": f"{plan['opens']:%H:%M}", "closes": f"{plan['closes']:%H:%M}"}


@router.post("/stations/merge", status_code=201)
def merge(user: Operations, m: Merge):
    if m.confirm != m.new_code:
        raise ApiError("invalid_input", "Please check the marked fields.", {"confirm": "Type the new code to confirm."})
    with connection() as c:
        return stations.merge(c, m.first, m.second, m.new_code, m.new_name, user["name"])


@router.get("/stations/{code}")
def station(user: Anyone, code: str):
    with connection() as c:
        return office.station(c, code.upper())


class StationChange(BaseModel):
    opens: time | None = None
    closes: time | None = None
    promised_times: dict[str, time] = {}


@router.patch("/stations/{code}")
def change_station(user: Operations, code: str, s: StationChange):
    with connection() as c:
        office.change_station(c, code.upper(), s.opens, s.closes, s.promised_times, user["name"])
        return office.station(c, code.upper())


# ---- pipeline

@router.get("/pipeline")
def show_pipeline(user: Anyone):
    with connection() as c:
        return office.pipeline(c)


@router.get("/pipeline/runs")
def runs(user: Anyone, page: Page = 1):
    with connection() as c:
        return office.runs(c, page)


@router.post("/pipeline/runs", status_code=201)
def run_now(user: Engineer):
    with connection() as c:
        at = clock.tick(c)
        return {"run_id": add_run(c, clock.business_date(c), "manual", user["name"], at)}


@router.get("/pipeline/runs/{run_id}")
def run(user: Anyone, run_id: int):
    with connection() as c:
        return office.run_details(c, run_id)


@router.get("/pipeline/steps/{step}")
def step(user: Anyone, step: str):
    with connection() as c:
        return office.step(c, step)


class Draft(BaseModel):
    title: Short
    sql_text: Annotated[Sql, AfterValidator(filled)]


@router.post("/pipeline/steps/{step}/drafts", status_code=201)
def new_draft(user: Engineer, step: str, d: Draft):
    with connection() as c:
        return office.save_draft(c, user["name"], d.title, d.sql_text, step_name=step)


@router.put("/pipeline/drafts/{draft_id}")
def change_draft(user: Engineer, draft_id: int, d: Draft):
    with connection() as c:
        return office.save_draft(c, user["name"], d.title, d.sql_text, draft_id=draft_id)


@router.delete("/pipeline/drafts/{draft_id}")
def delete_draft(user: Engineer, draft_id: int):
    with connection() as c:
        if not c.execute("DELETE FROM app.step_drafts WHERE draft_id=%s RETURNING draft_id", (draft_id,)).fetchone():
            raise ApiError("not_found", "This draft does not exist any more.")
    return {"deleted": True}


class Try(BaseModel):
    sql_text: Sql


@router.post("/pipeline/steps/{step}/check")
def check(user: Engineer, step: str, t: Try):
    with connection() as c:
        pipeline.current(c, step)
    return pipeline.try_sql(step, t.sql_text)


class Deploy(Try):
    summary: Reason
    expected_version: int


@router.post("/pipeline/steps/{step}/deploy", status_code=201)
def deploy(user: Engineer, step: str, d: Deploy):
    with connection() as c:
        return pipeline.deploy(c, step, d.sql_text, d.summary, d.expected_version, user["name"])


# ---- changes, messages, settings

@router.get("/changes")
def changes(user: Anyone, area: str | None = None, by: str | None = None, date_from: date | None = None, date_to: date | None = None, q: str | None = None, page: Page = 1):
    with connection() as c:
        return office.changes(c, area, by, date_from, date_to, q, page)


@router.get("/messages")
def messages(user: Operations):
    with connection() as c:
        return office.messages(c)


class Answered(BaseModel):
    answered: bool


@router.patch("/messages/{message_id}")
def answer_message(user: Operations, message_id: int, a: Answered):
    with connection() as c:
        office.answer_message(c, message_id, a.answered, user["name"])
    return {"saved": True}


class ServiceChange(BaseModel):
    base_paise: int | None = Field(default=None, ge=100, le=1_000_000)
    per_500g_paise: int | None = Field(default=None, ge=0, le=1_000_000)
    days: int | None = Field(default=None, ge=1, le=7)


@router.patch("/services/{code}")
def change_service(user: Admin, code: str, s: ServiceChange):
    with connection() as c:
        office.change_service(c, code.upper(), s.model_dump(), user["name"])
    return {"saved": True}


Role = Literal["operations", "engineer", "admin"]
Password = Annotated[str, Field(min_length=10, max_length=200)]


class NewUser(BaseModel):
    name: Short
    email: Annotated[str, Field(max_length=200, pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$"), AfterValidator(lambda v: v.strip().lower())]
    role: Role
    password: Password


class UserChange(BaseModel):
    role: Role | None = None
    active: bool | None = None
    password: Password | None = None


@router.get("/users")
def users(user: Admin):
    with connection() as c:
        return people.everyone(c)


@router.post("/users", status_code=201)
def add_user(user: Admin, u: NewUser):
    with connection() as c:
        return people.add(c, u.email, u.name, u.role, u.password, user["name"])


@router.patch("/users/{user_id}")
def change_user(user: Admin, user_id: int, u: UserChange):
    with connection() as c:
        people.change(c, user_id, u.role, u.active, u.password, user["name"])
    return {"saved": True}


@router.post("/day/close", status_code=201)
def close(user: Operations):
    with connection() as c:
        return close_day(c, user["name"])
