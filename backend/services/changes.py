"""The change log and the history of settings. Always written in the transaction of the change itself."""
from datetime import datetime


def log_change(conn, area: str, target: str, summary: str, before, after, by: str, at: datetime) -> str:
    row = conn.execute(
        """INSERT INTO ops.change_log (change_id, area, target, summary, before_value, after_value, changed_by, changed_at)
           VALUES ('CH-' || lpad(nextval('ops.change_no')::text, 5, '0'), %s,%s,%s,%s,%s,%s,%s) RETURNING change_id""",
        (area, target, summary, before, after, by, at)).fetchone()
    return row["change_id"]


def remember(conn, setting: str, item: str, old, new, by: str, at: datetime) -> None:
    conn.execute("INSERT INTO ops.settings_history (setting,item,old_value,new_value,valid_from,changed_by) VALUES (%s,%s,%s,%s,%s,%s)",
                 (setting, item, old, new, at, by))
