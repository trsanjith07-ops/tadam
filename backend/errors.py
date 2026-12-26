"""One shape for every error (plan, section 8.3)."""
import logging

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException

log = logging.getLogger("tadam")

STATUS = {"bad_request": 400, "not_logged_in": 401, "not_allowed": 403, "not_found": 404,
          "conflict": 409, "invalid_input": 422, "too_many_tries": 429, "unavailable": 503}


class ApiError(Exception):
    def __init__(self, code: str, message: str, fields: dict | None = None):
        self.code, self.message, self.fields = code, message, fields or {}


def answer(code: str, message: str, fields: dict | None = None) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message, "fields": fields or {}}}, STATUS[code])


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError):
        return answer(e.code, e.message, e.fields)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, e: RequestValidationError):
        fields = {".".join(str(p) for p in err["loc"][1:]) or "body": err["msg"].removeprefix("Value error, ")
                  for err in e.errors()}
        return answer("invalid_input", "Please check the marked fields.", fields)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, e: HTTPException):
        code = {v: k for k, v in STATUS.items()}.get(e.status_code, "bad_request")
        return answer(code, "This address does not exist." if e.status_code == 404 else "This request is not allowed.")

    @app.exception_handler(psycopg.OperationalError)
    @app.exception_handler(PoolTimeout)
    async def database_down(_: Request, e: Exception):
        log.error("database unavailable: %s", type(e).__name__)
        return answer("unavailable", "We cannot reach our records at the moment. Please try again in a minute.")

    @app.exception_handler(Exception)
    async def unexpected(_: Request, e: Exception):
        log.exception("unexpected error")
        return answer("unavailable", "Something went wrong on our side. Please try again in a minute.")
