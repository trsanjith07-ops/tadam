"""Public tracking, booking reference and proof of delivery."""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from .. import security
from ..db import connection
from ..errors import ApiError
from ..services.tracking import clean_number, track_many

router = APIRouter(dependencies=[Depends(security.limit_lookups)])
NO_MATCH = "These details do not match a parcel. Check the reference or number and the 4 digits."


@router.get("/track/examples")
def examples():
    """One parcel on its way, one on time, one late, chosen by query."""
    with connection() as c:
        def one(q):
            row = c.execute(q).fetchone()
            return row["tracking_no"] if row else None
        result = """SELECT tracking_no FROM pipeline.delivery_results WHERE {} AND promise_date =
                    (SELECT max(day) FROM pipeline.daily_on_time) ORDER BY tracking_no LIMIT 1"""
        return {"on_its_way": one("SELECT tracking_no FROM ops.parcels WHERE status IN ('in_transit','out_for_delivery') ORDER BY promise_date, tracking_no LIMIT 1"),
                "on_time": one(result.format("on_time")), "late": one(result.format("NOT on_time"))}


@router.get("/track/{tracking_no}")
def track_one(tracking_no: str):
    no = clean_number(tracking_no)
    with connection() as c:
        found = track_many(c, [no])
    if no not in found:
        raise ApiError("not_found", "We cannot find this tracking number.")
    return found[no]


class Numbers(BaseModel):
    tracking_nos: list[str] = Field(min_length=1, max_length=10)


@router.post("/track")
def track_list(body: Numbers):
    numbers = list(dict.fromkeys(clean_number(n)[:40] for n in body.tracking_nos))
    with connection() as c:
        found = track_many(c, numbers)
    return [{"found": True, **found[n]} if n in found else {"found": False, "tracking_no": n} for n in numbers]


class Reference(BaseModel):
    booking_ref: str = Field(min_length=1, max_length=20)
    phone_last4: str = Field(pattern=r"^\d{4}$")


@router.post("/track/reference")
def track_reference(body: Reference, request: Request):
    ref = clean_number(body.booking_ref)
    keys = security.check_digits_allowed(request, ref)
    with connection() as c:
        row = c.execute("SELECT tracking_no FROM app.bookings WHERE booking_ref=%s AND right(sender_phone,4)=%s",
                        (ref, body.phone_last4)).fetchone()
        if not row:
            security.wrong_digits(keys)
            raise ApiError("not_found", NO_MATCH)
        return track_many(c, [row["tracking_no"]])[row["tracking_no"]]


class Proof(BaseModel):
    tracking_no: str = Field(min_length=1, max_length=20)
    phone_last4: str = Field(pattern=r"^\d{4}$")


@router.post("/proof")
def proof(body: Proof, request: Request):
    no = clean_number(body.tracking_no)
    keys = security.check_digits_allowed(request, no)
    with connection() as c:
        row = c.execute("""SELECT b.receiver_name, s.event_at, st.name AS station, st.city FROM app.bookings b
            LEFT JOIN LATERAL (SELECT event_at, station_code FROM ops.scans WHERE tracking_no=b.tracking_no
                               AND event_type='DELIVERED' ORDER BY received_at LIMIT 1) s ON true
            LEFT JOIN ops.stations st USING (station_code)
            WHERE b.tracking_no=%s AND right(b.receiver_phone,4)=%s""", (no, body.phone_last4)).fetchone()
    if not row:
        security.wrong_digits(keys)
        raise ApiError("not_found", NO_MATCH)
    if not row["event_at"]:
        raise ApiError("conflict", "This parcel is not delivered yet. Proof is ready after the delivery scan.")
    return {"tracking_no": no, "delivered_at": row["event_at"], "station": f"{row['station']}, {row['city']}",
            "receiver": " ".join(p[0].upper() + "." for p in row["receiver_name"].split())}
