"""Settings come from the environment, or from .env in the project folder."""
import os
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_env_file() -> None:
    path = ROOT / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and not key.strip().startswith("#"):
                os.environ.setdefault(key.strip(), value.strip())


_load_env_file()

DB_HOST = os.environ.get("DB_HOST", "127.0.0.1")
DB_PORT = int(os.environ.get("DB_PORT", "5440"))
DB_NAME = os.environ.get("DB_NAME", "tadam")
SITE_PORT = int(os.environ.get("SITE_PORT", "8030"))
SITE_BIND = os.environ.get("SITE_BIND", "127.0.0.1")  # 0.0.0.0 only inside the container
ALLOWED_HOSTS = {f"127.0.0.1:{SITE_PORT}", f"localhost:{SITE_PORT}"}
WEB_DIST = ROOT / "web" / "dist"

COMPANY_START = date(2027, 1, 4)
SEED_DAYS = int(os.environ.get("SEED_DAYS", "57"))

PASSWORD_ENV = {
    "postgres": "POSTGRES_PASSWORD",
    "tadam_app": "TADAM_APP_PASSWORD",
    "tadam_pipeline": "TADAM_PIPELINE_PASSWORD",
    "tadam_reader": "TADAM_READER_PASSWORD",
}


def conninfo(user: str, dbname: str | None = None) -> dict:
    return {"host": DB_HOST, "port": DB_PORT, "dbname": dbname or DB_NAME,
            "user": user, "password": os.environ[PASSWORD_ENV[user]],
            "options": "-c timezone=Asia/Kolkata"}
