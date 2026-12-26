"""Prices, bookings, labels and cancelling."""
import re
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import AfterValidator, BaseModel, Field, field_validator

from .. import security
from ..db import connection
from ..errors import ApiError
from ..services import booking
from ..services.pricing import OTHER_REGION, SAME_REGION
from ..services.simulator import CONTENTS
from ..services.tracking import clean_number
from .public import filled

router = APIRouter(dependencies=[Depends(security.limit_lookups)])


def _phone(v: str) -> str:
    digits = re.sub(r"[\s()-]", "", v)
    digits = re.sub(r"^(\+91|0091|0)(?=\d{10}$)", "", digits)
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ValueError("Enter an Indian mobile number with 10 digits.")
    return digits


Text = Annotated[str, Field(max_length=100), AfterValidator(filled)]


class Quote(BaseModel):
    from_station: str
    to_station: str
    weight_g: int = Field(ge=100, le=30000)


class Person(BaseModel):
    name: Text
    phone: Annotated[str, AfterValidator(_phone)]
    address: Annotated[str, Field(max_length=300), AfterValidator(filled)]


class Booking(Quote):
    service: str
    contents: str
    sender: Person
    receiver: Person
    note: str | None = Field(default=None, max_length=300)
    agreed: bool
    request_key: str = Field(min_length=16, max_length=64)

    @field_validator("agreed")
    @classmethod
    def must_agree(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please agree to the rules before you book.")
        return v


class Reference(BaseModel):
    booking_ref: str = Field(min_length=1, max_length=20)


@router.get("/price-rules")
def price_rules():
    """What the price is made of, besides the prices of each service."""
    return {"same_city_paise": 0, "same_region_paise": SAME_REGION, "other_region_paise": OTHER_REGION, "step_g": 500,
            "max_weight_g": 30000, "contents": CONTENTS}


@router.post("/quote")
def quote(q: Quote):
    with connection() as c:
        return booking.quotes(c, q.from_station, q.to_station, q.weight_g)


@router.post("/bookings", status_code=201)
def book(b: Booking):
    with connection() as c:
        return booking.book(c, b.model_dump())


def _open(conn, tracking_no: str, ref: str, request: Request) -> dict:
    no = clean_number(tracking_no)
    keys = security.check_digits_allowed(request, no)
    row = booking.with_reference(conn, no, clean_number(ref))
    if not row:
        security.wrong_digits(keys)
        raise ApiError("not_found", "This booking reference does not belong to this parcel. Check both.")
    return row


@router.post("/bookings/{tracking_no}/label")
def label(tracking_no: str, body: Reference, request: Request):
    with connection() as c:
        return booking.label(c, _open(c, tracking_no, body.booking_ref, request))


@router.post("/bookings/{tracking_no}/cancel")
def cancel(tracking_no: str, body: Reference, request: Request):
    with connection() as c:
        row = _open(c, tracking_no, body.booking_ref, request)
        return {"tracking_no": row["tracking_no"], "status": booking.cancel(c, row["tracking_no"])}
