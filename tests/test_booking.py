"""Booking on the website, from price to delivery."""
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest

from backend.services.day import close_day
from backend.services.label import WIDTHS, code128

V1 = "/api/v1"


def order(**change):
    return {"from_station": "GDY", "to_station": "OKH", "service": "DAY", "weight_g": 2300, "contents": "Gifts",
            "sender": {"name": "Asha Rao", "phone": "+91 90000 11111", "address": "Guindy, Chennai"},
            "receiver": {"name": "Ravi Das", "phone": "9000022222", "address": "Okhla, Delhi"},
            "note": "", "agreed": True, "request_key": str(uuid.uuid4())} | change


def test_price_is_the_quoted_price(site):
    q = {x["code"]: x for x in site.post(V1 + "/quote", json={"from_station": "GDY", "to_station": "OKH", "weight_g": 2300}).json()}
    b = site.post(V1 + "/bookings", json=order(price_paise=1))
    assert b.status_code == 201
    assert b.json()["price_paise"] == q["DAY"]["price"]["total_paise"] == 9900 + 4 * 1800 + 4500
    assert b.json()["promise_date"] == q["DAY"]["promise_date"] == "2027-01-06"


def test_one_key_gives_one_booking(site, db):
    body = order()
    with ThreadPoolExecutor(8) as pool:
        numbers = {r.json()["tracking_no"] for r in pool.map(lambda _: site.post(V1 + "/bookings", json=body), range(8))}
    assert len(numbers) == 1
    assert db.execute("SELECT count(*) AS n FROM app.bookings WHERE request_key=%s", (body["request_key"],)).fetchone()["n"] == 1


@pytest.mark.parametrize("change,field", [
    ({"weight_g": 50}, "weight_g"), ({"weight_g": 30001}, "weight_g"), ({"to_station": "GDY"}, "to_station"), ({"to_station": "SCS"}, "to_station"),
    ({"service": "FAST"}, "service"), ({"contents": "Cash"}, "contents"), ({"agreed": False}, "agreed"),
    ({"sender": {"name": " ", "phone": "9000011111", "address": "x"}}, "sender.name"), ({"receiver": {"name": "R", "phone": "12345", "address": "x"}}, "receiver.phone")])
def test_wrong_input_names_the_field(site, change, field):
    r = site.post(V1 + "/bookings", json=order(**change))
    assert r.status_code == 422 and field in r.json()["error"]["fields"]


def test_label_and_cancel(site):
    b = site.post(V1 + "/bookings", json=order()).json()
    path = f"{V1}/bookings/{b['tracking_no']}"
    assert site.post(path + "/label", json={"booking_ref": "TDWRONG"}).status_code == 404
    label = site.post(path + "/label", json={"booking_ref": b["booking_ref"]}).json()
    assert label["to"]["name"] == "Ravi Das" and sum(label["bars"]) == 12 * 11 + 13 - 11 + 0 * len(label["bars"])
    assert site.post(path + "/cancel", json={"booking_ref": b["booking_ref"]}).json()["status"] == "cancelled"
    assert site.get(f"{V1}/track/{b['tracking_no']}").json()["status"] == "cancelled"


def test_code128():
    """Every character is 11 modules wide, the stop is 13, and the check digit is right for a known example."""
    assert all(sum(map(int, w)) == 11 for w in WIDTHS[:-1]) and sum(map(int, WIDTHS[-1])) == 13 and len(set(WIDTHS)) == 107
    text = "TDM000069008"
    bars = code128(text)
    codes, i = [], 0
    while i < len(bars) - 7:
        codes.append(WIDTHS.index("".join(map(str, bars[i:i + 6]))))
        i += 6
    assert codes[0] == 104 and (codes[0] + sum(n * c for n, c in enumerate(codes[1:-1], 1))) % 103 == codes[-1]
    read, digits = "", False
    for c in codes[1:-1]:
        if c == 99 and not digits:
            digits = True
        else:
            read += f"{c:02d}" if digits else chr(c + 32)
    assert read == text


def test_a_booking_travels_with_each_closed_day(site, act, run_queue):
    b = site.post(V1 + "/bookings", json=order()).json()
    track = f"{V1}/track/{b['tracking_no']}"
    assert site.get(track).json()["status"] == "booked"
    act(close_day, "test")
    run_queue()
    assert site.get(track).json()["status"] == "in_transit"
    r = site.post(f"{V1}/bookings/{b['tracking_no']}/cancel", json={"booking_ref": b["booking_ref"]})
    assert r.status_code == 409
    act(close_day, "test")
    waiting = site.get(track).json()
    assert waiting["status"] == "delivered" and waiting["result"]["confirmed"] is False and waiting["promised_time"] == "14:00"
    run_queue()
    done = site.get(track).json()
    assert done["result"]["confirmed"] is True and len(done["scans"]) == 6


def test_stations(site):
    assert len(site.get(V1 + "/stations").json()) == 14
    assert {s["code"] for s in site.get(V1 + "/stations?city=chennai").json()} == {"SCS", "GDY", "VLC", "ANN"}
    one = site.get(V1 + "/stations/gdy").json()
    assert one["merged_into"] is None and len(one["promised_times"]) == 3
    assert site.get(V1 + "/stations/ZZZ").status_code == 404
