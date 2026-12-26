"""Try and deploy the SQL of a pipeline step."""
import hashlib
from decimal import Decimal

import psycopg
from psycopg import sql as pgsql

from .. import clock, settings
from ..errors import ApiError
from .changes import log_change


def current(conn, step: str) -> dict:
    row = conn.execute("SELECT * FROM pipeline.step_versions WHERE step=%s ORDER BY version DESC LIMIT 1", (step,)).fetchone()
    if not row:
        raise ApiError("not_found", "This step does not exist.")
    return row


def clean(sql_text: str) -> str:
    text = sql_text.strip().rstrip(";").rstrip()
    if not text:
        raise ApiError("invalid_input", "Write the SQL first.", {"sql_text": "Write one SELECT."})
    return text


def try_sql(step: str, sql_text: str) -> dict:
    """Runs one SELECT with the limited pipeline login, reads 20 rows, and rolls everything back."""
    text = clean(sql_text)
    out = {"ok": False, "message": "", "columns": [], "rows": []}
    try:
        with psycopg.connect(**settings.conninfo("tadam_pipeline")) as conn:
            conn.read_only = True
            conn.execute("SET LOCAL statement_timeout='60s'")
            try:
                now = conn.execute(pgsql.SQL("SELECT * FROM {} LIMIT 0").format(pgsql.Identifier("pipeline", step))).description
                # prepare=True: PostgreSQL accepts one statement only. The new line ends a comment on the last line.
                cur = conn.execute(f"SELECT * FROM (\n{text}\n) AS tried LIMIT 20", prepare=True)
                want = [(c.name, c.type_display) for c in now]
                have = [(c.name, c.type_display) for c in cur.description]
                out["columns"] = [{"name": n, "type": t} for n, t in have]
                out["rows"] = [[str(v) if isinstance(v, Decimal) or v is not None and not isinstance(v, (int, bool, str)) else v for v in r] for r in cur.fetchall()]
                if have == want:
                    out |= {"ok": True, "message": "It runs, and the columns are the same as now."}
                else:
                    missing = [f"{n} ({t})" for n, t in want if (n, t) not in have]
                    extra = [f"{n} ({t})" for n, t in have if (n, t) not in want]
                    parts = [f"Missing: {', '.join(missing)}." if missing else "", f"New or different: {', '.join(extra)}." if extra else ""]
                    out["message"] = " ".join(["The columns must have the same names, types and order as now.", *filter(None, parts)])
            finally:
                conn.rollback()
    except psycopg.Error as e:
        out["message"] = (e.diag.message_primary or str(e)).strip()
    return out


def deploy(conn, step: str, sql_text: str, summary: str, expected_version: int, by: str) -> dict:
    at = clock.tick(conn)  # locks the clock, so two deployments wait for each other
    now = current(conn, step)
    if now["version"] != expected_version:
        raise ApiError("conflict", f"{now['deployed_by']} deployed version {now['version']} in the meantime. Compare it with your text first.")
    text = clean(sql_text)
    if text == now["sql_text"]:
        raise ApiError("invalid_input", "This is the same SQL as the current version.", {"sql_text": "Nothing has changed."})
    tried = try_sql(step, text)
    if not tried["ok"]:
        raise ApiError("invalid_input", tried["message"], {"sql_text": tried["message"]})
    version = now["version"] + 1
    conn.execute("INSERT INTO pipeline.step_versions VALUES (%s,%s,%s,%s,%s,%s,%s)",
                 (step, version, text, hashlib.sha256(text.encode()).hexdigest(), summary, by, at))
    log_change(conn, "pipeline", step, f"{summary} (version {version})", f"version {now['version']}", f"version {version}", by, at)
    return {"step": step, "version": version}
