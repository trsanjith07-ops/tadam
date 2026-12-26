"""The website: API under /api/v1, and the built React site for every other address."""
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import errors, security, settings
from .api import public, track
from .db import pool


@asynccontextmanager
async def lifespan(_: FastAPI):
    pool.open()
    yield
    pool.close()


# FastAPI's documentation page loads scripts from a CDN, so it stays off until we serve those files ourselves (stage 3).
app = FastAPI(title="Tadam", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url="/api/openapi.json")
errors.install(app)
app.add_middleware(GZipMiddleware, minimum_size=800)
app.middleware("http")(security.guard)
app.include_router(public.router, prefix="/api/v1")
app.include_router(track.router, prefix="/api/v1")


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def unknown_api(rest: str):
    raise errors.ApiError("not_found", "This address does not exist.")


app.mount("/assets", StaticFiles(directory=settings.WEB_DIST / "assets", check_dir=False), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def site(path: str):
    if path in ("favicon.svg", "chevron.svg", "robots.txt"):
        return FileResponse(settings.WEB_DIST / path)
    return FileResponse(settings.WEB_DIST / "index.html", headers={"Cache-Control": "no-cache"})


if __name__ == "__main__":
    uvicorn.run(app, host=settings.SITE_BIND, port=settings.SITE_PORT, access_log=False)
