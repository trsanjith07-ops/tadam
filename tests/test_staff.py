"""The staff API: login, roles on every path, and every change it can make."""
import os
import re

import pytest

from backend import security
from backend.services.office import safe_cell

S = "/api/v1/staff"
PEOPLE = {"operations": ("meera@tadam.example", "MEERA"), "engineer": ("arun@tadam.example", "ARUN"), "admin": ("farah@tadam.example", "FARAH")}
ALL, OPS, ENG, ADMIN = {"operations", "engineer", "admin"}, {"operations", "admin"}, {"engineer", "admin"}, {"admin"}
# The table in section 8.2 of the plan, written again here on purpose.
ROLES = {
    "POST /logout": ALL, "GET /me": ALL, "GET /dashboard": ALL, "GET /parcels": ALL, "GET /parcels/{no}": ALL, "GET /parcels.csv": ALL, "POST /parcels/{no}/scans": OPS,
    "GET /stations": ALL, "GET /stations/{code}": ALL, "PATCH /stations/{code}": OPS, "POST /stations/merge/preview": OPS, "POST /stations/merge": OPS,
    "GET /pipeline": ALL, "GET /pipeline/runs": ALL, "GET /pipeline/runs/{run_id}": ALL, "POST /pipeline/runs": ENG, "GET /pipeline/steps/{step}": ALL,
    "POST /pipeline/steps/{step}/drafts": ENG, "PUT /pipeline/drafts/{draft_id}": ENG, "DELETE /pipeline/drafts/{draft_id}": ENG,
    "POST /pipeline/steps/{step}/check": ENG, "POST /pipeline/steps/{step}/deploy": ENG, "GET /changes": ALL, "GET /messages": OPS, "PATCH /messages/{message_id}": OPS,
    "PATCH /services/{code}": ADMIN, "GET /users": ADMIN, "POST /users": ADMIN, "PATCH /users/{user_id}": ADMIN, "POST /day/close": OPS}


class Person:
    def __init__(self, site, role):
        self.site, (email, key) = site, PEOPLE[role]
        site.cookies.clear()
        r = site.post(S + "/login", json={"email": email, "password": os.environ[f"STAFF_PASSWORD_{key}"]})
        assert r.status_code == 200, r.text
        self.cookie, self.csrf = r.cookies["tadam_staff"], r.json()["csrf_token"]
        site.cookies.clear()

    def __call__(self, method, path, body=None):
        return self.site.request(method, S + path, json=body, headers={"Cookie": f"tadam_staff={self.cookie}", "X-CSRF-Token": self.csrf})


@pytest.fixture(scope="module")
def team(site):
    return {role: Person(site, role) for role in PEOPLE}


def paths(site):
    return {f"{m.upper()} {p.removeprefix(S)}" for p, ways in site.get("/api/openapi.json").json()["paths"].items() if p.startswith(S) for m in ways}


def test_every_path_checks_session_role_and_csrf(site, team):
    assert paths(site) - {"POST /login"} == set(ROLES)
    for path, allowed in ROLES.items():
        if path == "POST /logout":
            continue
        method, url = path.split(" ")
        url = re.sub(r"{\w*id}", "999999", re.sub(r"{(no|code|step)}", "NOTHING", url))
        assert site.request(method, S + url).status_code == 401, path
        for role, person in team.items():
            if path == "POST /day/close" and role in allowed or path == "POST /pipeline/runs" and role in allowed:
                continue  # these change something, and have their own tests
            status = person(method, url, None if method in ("GET", "DELETE") else {}).status_code
            assert (status == 403) == (role not in allowed), (path, role, status)
        if method != "GET":
            assert site.request(method, S + url, headers={"Cookie": f"tadam_staff={team['admin'].cookie}"}).status_code == 403, path


def test_login_cookie_and_lock(site, db, monkeypatch):
    r = site.post(S + "/login", json={"email": "meera@tadam.example", "password": os.environ["STAFF_PASSWORD_MEERA"]})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "max-age=28800" in cookie
    token = r.cookies["tadam_staff"]
    assert not db.execute("SELECT 1 FROM app.sessions WHERE token_sha256=%s", (token,)).fetchone()
    site.cookies.clear()
    monkeypatch.setattr(security, "_unknown", security.Limiter(1000, 300, "x"))
    answers = [site.post(S + "/login", json={"email": "arun@tadam.example", "password": "wrong"}).status_code for _ in range(6)]
    assert answers == [401] * 5 + [429]
    assert site.post(S + "/login", json={"email": "arun@tadam.example", "password": os.environ["STAFF_PASSWORD_ARUN"]}).status_code == 429
    db.execute("UPDATE app.users SET locked_until = now() - interval '1 second' WHERE email='arun@tadam.example'")
    assert site.post(S + "/login", json={"email": "arun@tadam.example", "password": os.environ["STAFF_PASSWORD_ARUN"]}).status_code == 200
    site.cookies.clear()


def test_logout_ends_the_session(site):
    p = Person(site, "engineer")
    assert p("GET", "/me").status_code == 200
    assert p("POST", "/logout").status_code == 200
    site.cookies.clear()
    assert p("GET", "/me").status_code == 401


def test_dashboard_agrees_with_direct_queries(team, db):
    d = team["engineer"]("GET", "/dashboard").json()
    row = db.execute("""SELECT promise_date::text AS day, count(*) AS n, count(*) FILTER (WHERE on_time) AS ok FROM pipeline.delivery_results
                        GROUP BY 1 ORDER BY 1 DESC LIMIT 1""").fetchone()
    last = d["last_day"]
    assert (last["day"], last["parcels"], last["on_time"], last["late"]) == (row["day"], row["n"], row["ok"], row["n"] - row["ok"])
    assert sum(s["late"] for s in d["late_by_station"]) == last["late"] and sum(s["parcels"] for s in d["late_by_station"]) == last["parcels"]
    usual = db.execute("""SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY on_time_pct) AS m, count(*) AS n FROM (SELECT DISTINCT ON (day) day, on_time_pct
        FROM pipeline.published_results ORDER BY day, run_id) x WHERE day < %s AND to_char(day,'D') = to_char(%s::date,'D')""", (last["day"], last["day"])).fetchone()
    assert d["usual"]["weeks"] == usual["n"] and abs(d["usual"]["on_time_pct"] - float(usual["m"])) < 0.06
    assert d["lower_than_usual"] is False and [s["status"] for s in d["last_run"]["steps"]] == ["success"] * 5


def test_parcel_search_and_csv(team, db):
    p = team["operations"]
    b = db.execute("SELECT b.* FROM app.bookings b JOIN pipeline.delivery_results r USING (tracking_no) WHERE NOT r.on_time LIMIT 1").fetchone()
    for q in (b["tracking_no"], b["booking_ref"], b["receiver_phone"], "+91 " + b["receiver_phone"]):
        rows = p("GET", f"/parcels?q={q.replace('+', '%2B')}").json()["rows"]
        assert b["tracking_no"] in {r["tracking_no"] for r in rows}
    late = p("GET", "/parcels?late=true").json()
    assert late["total"] == db.execute("SELECT count(*) AS n FROM pipeline.delivery_results WHERE NOT on_time").fetchone()["n"]
    assert len(late["rows"]) == 50 and {r["result"] for r in late["rows"]} == {"late"}
    text = p("GET", "/parcels.csv?late=true").text
    assert len(text.strip().splitlines()) == late["total"] + 1 and b["receiver_phone"] not in text and b["receiver_name"] not in text
    assert [safe_cell(v) for v in ("=1+1", "+1", "-1", "@x", "ok", None)] == ["'=1+1", "'+1", "'-1", "'@x", "ok", ""]


def test_add_scan_refuses_the_impossible(team, db):
    p = team["operations"]
    no = db.execute("""SELECT tracking_no FROM ops.parcels WHERE status='in_transit' AND dest_station='OKH' AND promise_date=(SELECT business_date+1 FROM app.company_clock) LIMIT 1""").fetchone()["tracking_no"]
    path = f"/parcels/{no}/scans"
    assert "event" in p("POST", path, {"event": "DELIVERED", "station": "OKH"}).json()["error"]["fields"]
    assert "station" in p("POST", path, {"event": "DEPARTED_SORT", "station": "OKH"}).json()["error"]["fields"]
    assert "event_at" in p("POST", path, {"event": "DEPARTED_SORT", "station": "SNG", "event_at": "2026-01-01T10:00"}).json()["error"]["fields"]
    assert "event_at" in p("POST", path, {"event": "DEPARTED_SORT", "station": "SNG", "event_at": "2030-01-01T10:00"}).json()["error"]["fields"]
    for event, station in (("DEPARTED_SORT", "SNG"), ("ARRIVED_STATION", "OKH"), ("OUT_FOR_DELIVERY", "OKH"), ("DELIVERY_FAILED", "OKH"), ("OUT_FOR_DELIVERY", "OKH"), ("DELIVERED", "OKH")):
        r = p("POST", path, {"event": event, "station": station})
        assert r.status_code == 201, r.text
    assert r.json()["status"] == "delivered" and r.json()["scans"][0]["recorded_by"] == "Meera Nair" and r.json()["next_scans"] == []
    assert not db.execute("SELECT 1 FROM app.planned_scans WHERE tracking_no=%s", (no,)).fetchone()


def last_change(db):
    return db.execute("SELECT * FROM ops.change_log ORDER BY changed_at DESC, change_id DESC LIMIT 1").fetchone()


def test_station_and_price_changes_are_logged(team, db, site):
    assert team["operations"]("PATCH", "/stations/GDY", {"opens": "22:00"}).status_code == 422
    assert team["operations"]("PATCH", "/stations/GDY", {"opens": "07:30", "promised_times": {"DAY": "13:30"}}).status_code == 200
    s = site.get("/api/v1/stations/GDY").json()
    assert s["opens"] == "07:30" and {t["service"]: t["time"] for t in s["promised_times"]}["Day"] == "13:30"
    assert (last_change(db)["before_value"], last_change(db)["after_value"], last_change(db)["changed_by"]) == ("14:00", "13:30", "Meera Nair")
    assert db.execute("SELECT new_value FROM ops.settings_history ORDER BY id DESC LIMIT 1").fetchone()["new_value"] == "13:30"
    assert team["admin"]("PATCH", "/services/DAY", {"base_paise": 10500}).status_code == 200
    assert last_change(db)["after_value"] == "₹105"
    n = db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"]
    assert team["admin"]("PATCH", "/services/DAY", {"base_paise": 10500}).status_code == 200
    assert db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"] == n


def test_drafts_check_deploy_and_runs(team, run_queue):
    e = team["engineer"]
    step = e("GET", "/pipeline/steps/parcel_promises").json()
    assert step["drafts"][0]["title"] == "Simplify the promise lookup" and step["versions"][0]["version"] == 1
    assert e("POST", "/pipeline/steps/parcel_promises/check", {"sql_text": step["drafts"][0]["sql_text"]}).json()["ok"] is True
    assert e("POST", "/pipeline/steps/parcel_promises/check", {"sql_text": "DROP TABLE ops.scans"}).json()["ok"] is False
    d = e("POST", "/pipeline/steps/daily_on_time/drafts", {"title": "Test", "sql_text": "SELECT 1"}).json()["id"]
    assert e("PUT", f"/pipeline/drafts/{d}", {"title": "Test 2", "sql_text": "SELECT 2"}).status_code == 200
    assert e("GET", "/pipeline/steps/daily_on_time").json()["drafts"][0]["title"] == "Test 2"
    assert e("DELETE", f"/pipeline/drafts/{d}").status_code == 200
    sql = step["versions"][0]["sql_text"] + "\n-- a comment"
    assert e("POST", "/pipeline/steps/parcel_promises/deploy", {"sql_text": sql, "summary": "Comment", "expected_version": 1}).json()["version"] == 2
    assert e("POST", "/pipeline/steps/parcel_promises/deploy", {"sql_text": sql + "s", "summary": "Again", "expected_version": 1}).status_code == 409
    assert e("POST", "/pipeline/runs").status_code == 201
    assert e("POST", "/pipeline/runs").status_code == 409
    assert team["operations"]("POST", "/day/close").status_code == 409
    assert run_queue() == [True]
    run = e("GET", "/pipeline/runs").json()["rows"][0]
    detail = e("GET", f"/pipeline/runs/{run['id']}").json()
    assert detail["trigger"] == "manual" and {s["step"]: s["version"] for s in detail["steps"]}["parcel_promises"] == 2


def test_merge_through_the_api(team, db):
    p = team["operations"]
    assert p("POST", "/stations/merge/preview", {"first": "GDY", "second": "VLC"}).status_code == 422  # GDY has a new promised time by now
    assert p("PATCH", "/stations/GDY", {"promised_times": {"DAY": "14:00"}}).status_code == 200
    assert p("POST", "/stations/merge/preview", {"first": "GDY", "second": "VLC"}).json()["city"] == "Chennai"
    body = {"first": "GDY", "second": "VLC", "new_code": "GVY", "new_name": "Guindy Velachery"}
    assert "confirm" in p("POST", "/stations/merge", body | {"confirm": "GDY"}).json()["error"]["fields"]
    n = db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"]
    assert p("POST", "/stations/merge", body | {"confirm": "GVY"}).status_code == 201
    assert db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"] == n + 1
    assert p("GET", "/stations/GDY").json()["merged_into"] == "GVY" and len(p("GET", "/stations/GVY").json()["promised_times"]) == 3
    assert p("PATCH", "/stations/GDY", {"opens": "09:00"}).status_code == 409


def test_messages(site, team):
    site.post("/api/v1/help-requests", json={"name": "Asha", "contact": "9000011111", "topic": "Tracking", "message": "Where is it?"})
    m = team["operations"]("GET", "/messages").json()[0]
    assert m["message"] == "Where is it?" and m["answered_at"] is None
    assert team["operations"]("PATCH", f"/messages/{m['id']}", {"answered": True}).status_code == 200
    assert team["operations"]("GET", "/messages").json()[0]["answered_by"] == "Meera Nair"


def test_users_and_the_last_admin(site, team):
    a = team["admin"]
    farah = next(u for u in a("GET", "/users").json() if u["role"] == "admin")
    assert "password_hash" not in farah
    assert a("PATCH", f"/users/{farah['id']}", {"active": False}).status_code == 409
    assert a("PATCH", f"/users/{farah['id']}", {"role": "engineer"}).status_code == 409
    new = {"name": "Test Person", "email": "Test@tadam.example", "role": "operations", "password": "only-for-this-test"}
    uid = a("POST", "/users", new).json()["id"]
    assert "email" in a("POST", "/users", new).json()["error"]["fields"]
    r = site.post(S + "/login", json={"email": "test@tadam.example", "password": new["password"]})
    cookie = {"Cookie": f"tadam_staff={r.cookies['tadam_staff']}"}
    site.cookies.clear()
    assert site.get(S + "/me", headers=cookie).status_code == 200
    assert a("PATCH", f"/users/{uid}", {"active": False}).status_code == 200
    assert site.get(S + "/me", headers=cookie).status_code == 401


def test_changes_filters(team):
    c = team["engineer"]("GET", "/changes?area=user&by=Farah%20Khan").json()
    assert c["total"] >= 3 and {r["area"] for r in c["rows"]} == {"user"}
