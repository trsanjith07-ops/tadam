"""The title, description and share picture of each public page, for visitors that do not run JavaScript."""
import json
from functools import lru_cache
from html import escape

from . import settings


@lru_cache(maxsize=1)
def _files(built: int) -> tuple[str, dict]:
    return ((settings.WEB_DIST / "index.html").read_text("utf-8"), json.loads((settings.WEB_DIST / "pages.json").read_text("utf-8")))


def page(path: str, base: str) -> str:
    html, texts = _files((settings.WEB_DIST / "index.html").stat().st_mtime_ns)  # read again after a new build
    first = path.split("/")[0]
    if first == "staff":
        return html.replace("<title>Tadam</title>", '<title>Tadam staff</title><meta name="robots" content="noindex, nofollow">')
    t = texts.get(f"/{first}", {"title": "Page not found | Tadam", "description": ""})
    title, text = escape(t["title"]), escape(t["description"])
    share = "".join(f'<meta property="og:{k}" content="{v}">' for k, v in {
        "type": "website", "site_name": "Tadam", "title": title, "description": text, "image": f"{base}share.jpg", "image:width": 1200, "image:height": 630,
        "image:alt": "The Tadam logo on a photo of a parcel"}.items())
    return html.replace("<title>Tadam</title>", f'<title>{title}</title>{share}<meta name="twitter:card" content="summary_large_image">', 1).replace(
        'name="description" content=""', f'name="description" content="{text}"', 1)
