"""Public pages of the API: prices, tracking, privacy, guards."""
import pytest

from backend.services.pricing import price_parts, zone_paise

V1 = "/api/v1"


@pytest.fixture
def web(site):
    class Web:
        def get(self, path, **k):
            return site.get(V1 + path, **k)

        def post(self, path, **k):
            return site.post(V1 + path, **k)
    return Web()


def test_prices():
    assert zone_paise("Chennai", "South", "Chennai", "South") == 0
    assert zone_paise("Chennai", "South", "Kochi", "South") == 2000
    assert zone_paise("Chennai", "South", "Delhi", "North") == 4500
    assert price_parts(9900, 1800, 500, 0)["total_paise"] == 9900
    assert price_parts(9900, 1800, 501, 0)["total_paise"] == 11700
    assert price_parts(15900, 2500, 2300, 4500)["total_paise"] == 30400


def test_company_numbers_equal_a_direct_count(web, db):
    day = web.get("/company").json()["last_day"]
    row = db.execute("""SELECT count(*) AS n, count(*) FILTER (WHERE s.event_at <= (p.promise_date + pr.promised_time) AT TIME ZONE 'Asia/Kolkata') AS ok
        FROM ops.parcels p JOIN ops.delivery_promises pr ON pr.station_code=p.dest_station AND pr.service_code=p.service_code
        JOIN (SELECT DISTINCT tracking_no, event_at FROM ops.scans WHERE event_type='DELIVERED') s USING (tracking_no)
        WHERE p.promise_date=%s""", (day["day"],)).fetchone()
    n, ok = row["n"], row["ok"]
    assert (day["parcels"], day["on_time"], day["late"]) == (n, ok, n - ok)
    assert web.get("/company").json()["active_stations"] == 12


def test_examples_are_what_they_say(web):
    ex = web.get("/track/examples").json()
    assert web.get(f"/track/{ex['on_its_way']}").json()["status"] == "in_transit"
    assert web.get(f"/track/{ex['on_time']}").json()["result"]["on_time"] is True
    assert web.get(f"/track/{ex['late']}").json()["result"]["on_time"] is False


def test_tracking_shows_no_people(web, db):
    no = web.get("/track/examples").json()["late"]
    text = web.get(f"/track/{no}").text
    row = db.execute("SELECT sender_name, sender_phone, receiver_name, receiver_phone, booking_ref FROM app.bookings WHERE tracking_no=%s", (no,)).fetchone()
    assert not [v for v in row.values() if v in text] and "scanner" not in text


def test_a_scan_sent_twice_is_shown_once(web, db):
    no = db.execute("SELECT tracking_no FROM ops.scans GROUP BY tracking_no, event_type, event_at HAVING count(*) > 1 LIMIT 1").fetchone()["tracking_no"]
    events = [s["event"] for s in web.get(f"/track/{no}").json()["scans"]]
    assert len(events) == len(set(events))


def test_many_numbers_and_unknown(web):
    no = web.get("/track/examples").json()["on_time"]
    answer = web.post("/track", json={"tracking_nos": [no, "TDM999999999", "'; DROP TABLE x"]}).json()
    assert [a["found"] for a in answer] == [True, False, False]
    assert web.post("/track", json={"tracking_nos": ["x"] * 11}).status_code == 422
    r = web.get("/track/TDM999999999")
    assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"


def test_reference_and_proof(web, db):
    no = web.get("/track/examples").json()["on_time"]
    ref, sender, receiver, name = db.execute("SELECT booking_ref, right(sender_phone,4) AS s, right(receiver_phone,4) AS r, receiver_name FROM app.bookings WHERE tracking_no=%s", (no,)).fetchone().values()
    assert web.post("/track/reference", json={"booking_ref": ref.lower(), "phone_last4": sender}).json()["tracking_no"] == no
    proof = web.post("/proof", json={"tracking_no": no, "phone_last4": receiver})
    assert proof.status_code == 200 and name not in proof.text


def test_guards(web):
    assert web.post("/quote", json={}, headers={"Origin": "http://evil.example"}).status_code == 403
    assert web.get("/company", headers={"Host": "evil.example"}).status_code == 400
    assert "script-src 'self'" in web.get("/company").headers["content-security-policy"]
