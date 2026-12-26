"""Security headers, Host and Origin checks, and limits on tries."""
import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from . import settings
from .errors import ApiError, answer

CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; "
       "connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")


async def guard(request: Request, call_next):
    if request.headers.get("host", "") not in settings.ALLOWED_HOSTS:
        return answer("bad_request", "This address is not served here.")
    if request.method not in ("GET", "HEAD"):
        origin = request.headers.get("origin")
        if origin and origin.removeprefix("http://") not in settings.ALLOWED_HOSTS:
            return answer("not_allowed", "This request came from another site.")
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = CSP
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


class Limiter:
    def __init__(self, tries: int, seconds: int, message: str):
        self.tries, self.seconds, self.message = tries, seconds, message
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def _recent(self, key: str) -> deque:
        hits, now = self._hits[key], time.monotonic()
        while hits and hits[0] <= now - self.seconds:
            hits.popleft()
        return hits

    def check(self, key: str) -> None:
        with self._lock:
            if len(self._recent(key)) >= self.tries:
                raise ApiError("too_many_tries", self.message)

    def hit(self, key: str) -> None:
        with self._lock:
            if len(self._hits) > 10_000:
                for k in [k for k in self._hits if not self._recent(k)]:
                    del self._hits[k]
            self._recent(key).append(time.monotonic())

    def clear(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


_lookups = Limiter(60, 60, "That was a lot of requests. Please wait a minute and try again.")
_logins = Limiter(30, 300, "There were many wrong tries from this address. Please wait 5 minutes and try again.")
_unknown = Limiter(5, 300, "There were 5 wrong tries. Please wait 5 minutes and try again.")  # the same for known and unknown emails
_digits = Limiter(5, 300, "The details did not match 5 times. Please wait 5 minutes and try again.")


def limit_lookups(request: Request) -> None:
    key = request.client.host if request.client else "?"
    _lookups.check(key)
    _lookups.hit(key)


def check_digits_allowed(request: Request, subject: str) -> list[str]:
    """Wrong phone digits count for the address and for the parcel, so neither can be guessed."""
    keys = [f"a:{request.client.host if request.client else '?'}", f"s:{subject}"]
    for k in keys:
        _digits.check(k)
    return keys


def wrong_digits(keys: list[str]) -> None:
    for k in keys:
        _digits.hit(k)
