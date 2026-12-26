"""Staff users, login and sessions."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from .. import clock
from ..errors import ApiError
from . import passwords
from .changes import log_change, remember

ROLES = ("operations", "engineer", "admin")
HOURS, TRIES, WAIT = 8, 5, timedelta(minutes=5)
LOCKED = "There were 5 wrong tries. Please wait 5 minutes and try again."


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def login(conn, email: str, password: str) -> dict | None:
    """Returns the session, or None for a wrong email or password. Wrong tries are counted here."""
    now = datetime.now(timezone.utc)
    u = conn.execute("SELECT * FROM app.users WHERE email=%s FOR UPDATE", (email.strip().lower(),)).fetchone()
    if u and u["locked_until"] and u["locked_until"] > now:
        raise ApiError("too_many_tries", LOCKED)
    fits = passwords.fits(u["password_hash"] if u else passwords.NOBODY, password)
    if not u or not fits or not u["active"]:
        if u:
            wrong = (0 if u["locked_until"] else u["failed_logins"]) + 1
            conn.execute("UPDATE app.users SET failed_logins=%s, locked_until=%s WHERE user_id=%s",
                         (wrong, now + WAIT if wrong >= TRIES else None, u["user_id"]))
        return None
    conn.execute("UPDATE app.users SET failed_logins=0, locked_until=NULL WHERE user_id=%s", (u["user_id"],))
    conn.execute("DELETE FROM app.sessions WHERE expires_at < now()")
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    conn.execute("INSERT INTO app.sessions (token_sha256,user_id,csrf_token,expires_at) VALUES (%s,%s,%s,%s)",
                 (digest(token), u["user_id"], csrf, now + timedelta(hours=HOURS)))
    return {"token": token, "csrf_token": csrf, "name": u["full_name"], "role": u["role"], "email": u["email"]}


def who(conn, token: str) -> dict | None:
    return conn.execute("""SELECT u.user_id, u.full_name AS name, u.role, u.email, s.csrf_token FROM app.sessions s JOIN app.users u USING (user_id)
                           WHERE s.token_sha256=%s AND s.expires_at > now() AND u.active""", (digest(token),)).fetchone()


def everyone(conn) -> list[dict]:
    return conn.execute("SELECT user_id AS id, full_name AS name, email, role, active FROM app.users ORDER BY active DESC, full_name").fetchall()


def add(conn, email: str, name: str, role: str, password: str, by: str) -> dict:
    at = clock.tick(conn)
    row = conn.execute("INSERT INTO app.users (email,full_name,role,password_hash) VALUES (%s,%s,%s,%s) ON CONFLICT (email) DO NOTHING RETURNING user_id AS id",
                       (email, name, role, passwords.make(password))).fetchone()
    if not row:
        raise ApiError("invalid_input", "Please check the marked fields.", {"email": "A user with this email exists already."})
    remember(conn, "role", email, None, role, by, at)
    log_change(conn, "user", email, f"Added {name} as {role}", None, role, by, at)
    return row


def change(conn, user_id: int, role: str | None, active: bool | None, password: str | None, by: str) -> None:
    at = clock.tick(conn)  # one change at a time, so two admins cannot remove each other at once
    u = conn.execute("SELECT * FROM app.users WHERE user_id=%s", (user_id,)).fetchone()
    if not u:
        raise ApiError("not_found", "This user does not exist.")
    new_role, new_active = role or u["role"], u["active"] if active is None else active
    if u["role"] == "admin" and u["active"] and (new_role != "admin" or not new_active) and conn.execute(
            "SELECT count(*) AS n FROM app.users WHERE role='admin' AND active").fetchone()["n"] == 1:
        raise ApiError("conflict", f"{u['full_name']} is the last admin. Make somebody else an admin first.")
    if new_role != u["role"]:
        remember(conn, "role", u["email"], u["role"], new_role, by, at)
        log_change(conn, "user", u["email"], f"Role of {u['full_name']} is now {new_role}", u["role"], new_role, by, at)
    if new_active != u["active"]:
        word = {True: "active", False: "switched off"}
        log_change(conn, "user", u["email"], f"{u['full_name']} is now {word[new_active]}", word[u["active"]], word[new_active], by, at)
    if password:
        log_change(conn, "user", u["email"], f"Set a new password for {u['full_name']}", None, None, by, at)
    conn.execute("UPDATE app.users SET role=%s, active=%s, password_hash=%s, failed_logins=0, locked_until=NULL WHERE user_id=%s",
                 (new_role, new_active, passwords.make(password) if password else u["password_hash"], user_id))
    if not new_active or password:
        conn.execute("DELETE FROM app.sessions WHERE user_id=%s", (user_id,))
