"""The company clock. Business never uses the real time of the computer."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

INDIA = ZoneInfo("Asia/Kolkata")


def business_date(conn) -> date:
    return conn.execute("SELECT business_date FROM app.company_clock").fetchone()["business_date"]


def tick(conn) -> datetime:
    """Move the company time on by one minute and return it. Locks the clock for this transaction."""
    row = conn.execute("UPDATE app.company_clock SET company_time = company_time + interval '1 minute' "
                       "RETURNING company_time").fetchone()
    return row["company_time"].astimezone(INDIA)
