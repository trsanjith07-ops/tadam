"""The website: API under /api/v1, and the built React site for every other address."""
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from . import errors, pages, security, settings
from .api import bookings, public, staff, track
from . import db


class Assets(StaticFiles):
    """Built files have a new name whenever they change, so a browser may keep them."""
    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.start()
    yield
    db.stop()


# FastAPI's own documentation page loads scripts from a CDN. /api/docs shows the same Swagger UI from our own files.
app = FastAPI(title="Tadam", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url="/api/openapi.json")
errors.install(app)
app.add_middleware(GZipMiddleware, minimum_size=800)
app.middleware("http")(security.guard)
app.include_router(public.router, prefix="/api/v1")
app.include_router(track.router, prefix="/api/v1")
app.include_router(bookings.router, prefix="/api/v1")
app.include_router(staff.router, prefix="/api/v1")


@app.get("/api/docs", include_in_schema=False)
def api_docs():
    return FileResponse(settings.WEB_DIST / "api-docs" / "index.html")


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def unknown_api(rest: str):
    raise errors.ApiError("not_found", "This address does not exist.")


app.mount("/api-docs", StaticFiles(directory=settings.WEB_DIST / "api-docs", check_dir=False), name="api-docs")
app.mount("/assets", Assets(directory=settings.WEB_DIST / "assets", check_dir=False), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def site(path: str, request: Request):
    if path in ("favicon.svg", "chevron.svg", "robots.txt", "share.jpg"):
        return FileResponse(settings.WEB_DIST / path)
    hidden = {"X-Robots-Tag": "noindex, nofollow"} if path.split("/")[0] == "staff" else {}
    return HTMLResponse(pages.page(path, str(request.base_url)), headers={"Cache-Control": "no-cache"} | hidden)


if __name__ == "__main__":
    uvicorn.run(app, host=settings.SITE_BIND, port=settings.SITE_PORT, access_log=False)
