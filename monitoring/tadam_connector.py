"""Tadam's connector for FAULTLINE: where the on-time number, its steps and the changes are, and how a change is undone on a copy.

It only reads, with the login tadam_reader. What each function must return is in FAULTLINE's docs/INTEGRATION.md."""
import os
import re
from datetime import date

from psycopg import sql

from faultline.connectors.base import Check, Fact, NotAvailable, SettingFix, Undo
from faultline.connectors.postgres import PostgresConnector

# Every parcel that was due, with its result if it was delivered.
RECORDS = "FROM parcels p LEFT JOIN delivery_results r ON r.tracking_no = p.tracking_no"
BAD = "NOT r.on_time"
RESULT = f"CASE WHEN r.tracking_no IS NULL THEN 'missing' WHEN {BAD} THEN 'bad' ELSE 'good' END"
FIELDS = {"station": "coalesce(r.delivery_station, p.dest_station)", "service": "p.service_code"}

# What may be copied to the sandbox. Private columns are replaced, small tables of settings are copied whole.
PRIVATE = {"parcels": ["tracking_no"], "scans": ["tracking_no", "recorded_by"]}
WHOLE = {"station_code_map", "delivery_promises", "services", "stations"}

# The change log says "station" for three different things. station_code_map and settings_history tell which one it was.
# Closing a day is in the log too, as a setting. It changes nothing in the pipeline, so it is left out.
CHANGES = r"""
SELECT l.change_id AS ref, l.summary, l.before_value AS before_ref, l.after_value AS after_ref, l.changed_at AS effective_at, true AS logged,
       CASE WHEN l.area = 'pipeline' THEN 'code' WHEN m.new_code IS NOT NULL THEN 'network' ELSE 'config' END AS layer,
       CASE WHEN l.area = 'pipeline' THEN l.target
            WHEN m.new_code IS NOT NULL THEN 'scans.station_code ' || l.target
            WHEN h.item IS NOT NULL THEN 'delivery_promises.' || replace(h.item, ' ', '.') || '.promised_time'
            WHEN l.area = 'station' THEN 'opening hours'
            WHEN l.area = 'service' AND l.summary NOT LIKE '%%: days is now %%' THEN 'prices'
            WHEN l.area = 'user' THEN 'staff users' WHEN l.area = 'setting' THEN 'help texts' ELSE l.area || 's.' || l.target END AS target,
       CASE WHEN l.area = 'pipeline' THEN substring(l.after_value from '\d+')::int
            <= (SELECT max(version) FROM step_runs s WHERE s.step = l.target AND s.status = 'success') END AS ran,
       m.old_code, m.new_code, h.item,
       h.id = (SELECT max(id) FROM settings_history n WHERE n.setting = h.setting AND n.item = h.item) AS newest
FROM change_log l
LEFT JOIN station_code_map m ON l.area = 'station' AND m.new_code = l.target AND l.after_value = l.target
LEFT JOIN (settings_history h JOIN services v ON v.service_code = split_part(h.item, ' ', 2))
       ON l.area = 'station' AND h.setting = 'promised_time' AND h.valid_from = l.changed_at AND h.old_value = l.before_value
      AND h.new_value = l.after_value AND l.summary LIKE '%%: ' || v.name || ' is now promised by %%'
WHERE l.changed_at >= %s AND l.changed_at < %s AND NOT (l.area = 'setting' AND l.target = 'company date')
ORDER BY l.changed_at, l.change_id"""


class Connector(PostgresConnector):
    name, title, schema, raw_table = "tadam", "Tadam", ["pipeline", "ops"], "scans"
    default_url = os.getenv("PLATFORM_DB_URL", "")
    newest_run_sql = """SELECT s.step, r.run_id, s.version, s.status, r.started_at, s.finished_at FROM runs r JOIN step_runs s USING (run_id)
WHERE r.run_id = (SELECT max(run_id) FROM runs) ORDER BY s.step"""
    ended = {"success", "failed", "skipped"}
    record_words = {"records": "parcels", "good": "on time", "bad": "late"}
    priority_limit = 100
    main_metric, metrics = "on_time_pct", ["on_time_pct", "counted_pct"]
    history_tables = ["published_results", "step_runs"]

    # ---- The number

    def watched_metrics(self, metric): return [metric] + [m for m in self.metrics if m != metric]
    def metric_step(self, metric): return "daily_on_time" if metric == "on_time_pct" else "delivery_results"

    def metric_sql(self, metric):
        if metric == "on_time_pct":
            return "SELECT day, on_time_pct AS value FROM daily_on_time"
        return f"SELECT p.promise_date AS day, 100.0 * count(r.tracking_no) / count(*) AS value {RECORDS} GROUP BY 1"

    def metric_history(self, metric, days):
        return self._ask(f"""SELECT d.day, n.value FROM (SELECT DISTINCT promise_date AS day FROM parcels) d LEFT JOIN ({self.metric_sql(metric)}) n ON n.day = d.day
WHERE d.day <= (SELECT max(business_date) FROM runs) AND d.day > (SELECT max(business_date) FROM runs) - %s ORDER BY 1""", (days,))

    def published_history(self, metric, days):
        if metric != "on_time_pct":
            return Fact(self.title, "Tadam does not publish this number", [])
        return self._ask("""SELECT day, (array_agg(on_time_pct ORDER BY run_id))[1] AS first, (array_agg(on_time_pct ORDER BY run_id DESC))[1] AS now, count(*) AS runs
FROM published_results WHERE day > (SELECT max(business_date) FROM runs) - %s GROUP BY 1 ORDER BY 1""", (days,))

    # ---- The pipeline

    def lineage(self, all_versions=False):
        return self._lineage(f"SELECT {'' if all_versions else 'DISTINCT ON (step) '}step, sql_text FROM step_versions ORDER BY step, version DESC")

    def code_that_ran(self):
        return dict(self.conn.execute("SELECT s.step, v.sql_text FROM step_runs s JOIN step_versions v USING (step, version) WHERE s.run_id = (SELECT max(run_id) FROM runs)").fetchall())

    def job_runs(self, since, until):
        return self._ask("SELECT s.step AS job, s.status, coalesce(s.started_at, r.started_at) AS started_at, s.finished_at, NULL AS error FROM step_runs s JOIN runs r USING (run_id) WHERE r.started_at >= %s AND r.started_at < %s ORDER BY r.run_id", (since, until))

    def components(self):
        return Fact(self.title, "Settings of Tadam that the pipeline does not read", [{"name": n, "can_alter": []} for n in ("opening hours", "prices", "staff users", "help texts")])

    def step_checks(self, step, days):
        if step != "parcel_promises":
            return []
        fact = self._ask("""SELECT j.promise_date AS day, 100.0 * avg((x.promised_time = TIME '10:30')::int) AS number FROM parcel_journeys j JOIN parcel_promises x USING (tracking_no)
WHERE j.promise_date = ANY(%s) GROUP BY 1""", (days,))
        return [(fact, [Check("parcels promised by 10:30, per 100", {date.fromisoformat(r["day"]): r["number"] for r in fact.result}, min_change=3, floor=1)])]

    # ---- The parcels behind the number. The priority parcels are those of the service Sunrise

    def affected_groups(self, metric, days):
        bad = BAD if metric == "on_time_pct" else "r.tracking_no IS NULL"
        return self._ask(f"""SELECT p.promise_date AS day, g.field, g.value, count(*) AS records, count(*) FILTER (WHERE {bad}) AS bad, count(*) FILTER (WHERE {bad} AND p.service_code = 'SUNRISE') AS priority_bad
{RECORDS} CROSS JOIN LATERAL (VALUES ('station', {FIELDS['station']}), ('service', p.service_code)) AS g(field, value) WHERE p.promise_date = ANY(%s) GROUP BY 1, 2, 3 ORDER BY 1, 2, 3""", (days,))

    def _group(self, field): return f" AND {FIELDS[field]} = %s" if field else ""

    def priority_bad(self, metrics, day, field, value):
        return self._ask(f"SELECT count(*) AS priority_bad {RECORDS} WHERE p.promise_date = %s AND p.service_code = 'SUNRISE' AND {BAD}{self._group(field)}", (day, value) if field else (day,))

    def first_bad_at(self, metric, day, field, value):
        return self._ask(f"SELECT min(r.delivered_at) AS first_bad_at {RECORDS} WHERE p.promise_date = %s AND {BAD}{self._group(field)}", (day, value) if field else (day,))

    def records_due(self, day):
        return self._ask("SELECT service_code AS priority, count(*) AS records FROM parcels WHERE promise_date = %s GROUP BY 1 ORDER BY 1", (day,))

    def record_results_sql(self):
        return f"SELECT p.tracking_no AS record, p.service_code AS priority, {RESULT} AS result {RECORDS} WHERE p.promise_date = %s"

    def domain_checks(self, metric, days, field, value): return None, []

    # ---- The changes, and how each is undone

    def changes(self, since, until): return self._ask(CHANGES, (since, until))

    def kept_versions(self):
        return self._ask("""SELECT 'code' AS kind, count(DISTINCT step) AS things, count(*) AS versions FROM step_versions
UNION ALL SELECT 'config', count(DISTINCT item), count(*) FROM settings_history WHERE setting = 'promised_time'""")

    def undo(self, change, days):
        if change["layer"] == "code":
            return self._undo_sql(change)
        if change["layer"] == "network":     # after a merge, station_code_map keeps the promised times under the first old code
            return Undo(f"Use {change['old_code']} again instead of {change['new_code']}", "scans",
                        "UPDATE scans SET station_code = %s WHERE station_code = %s", params=(change["old_code"], change["new_code"])), "", None
        if change["item"]:
            return self._undo_promised_time(change)
        return None, "This is not a value that the pipeline reads, or its earlier value cannot be replayed", None

    def _undo_sql(self, change):
        step, before, after = change["target"], *(int(re.search(r"\d+", change[ref])[0]) for ref in ("before_ref", "after_ref"))
        row = self.conn.execute("SELECT sql_text FROM step_versions WHERE step = %s AND version = %s", (step, before)).fetchone()
        if row is None or self.uses_current_time(row[0]):
            return None, f"Version {before} of {step} is not stored, or uses the current time", None
        return Undo(f"Run version {before} of {step}", step, row[0], version=after), "", None

    def _undo_promised_time(self, change):
        """If the time was changed again later, this value is not in force. Then the statement finds nothing, unless the later change is undone first."""
        (station, service), before, after = change["item"].split(), change["before_ref"], change["after_ref"]
        return Undo(f"Promise {service} at {station} by {before} again instead of {after}", "delivery_promises",
                    "UPDATE delivery_promises SET promised_time = %s WHERE station_code = %s AND service_code = %s AND promised_time = %s",
                    params=(before, station, service, after), changes_shape=change["newest"],
                    setting=SettingFix(f"settings/delivery_promises/{station}/{service}", after, before, change["effective_at"])), "", None

    def setting_now(self, file):
        row = self.conn.execute("SELECT to_char(promised_time, 'HH24:MI') FROM delivery_promises WHERE station_code = %s AND service_code = %s", file.split("/")[2:]).fetchone()
        return row and row[0]

    # ---- Copies for the sandbox

    def copy_table(self, table, days):
        columns = self._columns(table)
        if table not in PRIVATE and table not in WHOLE:
            raise NotAvailable(f"We do not know which columns of {table} are private")
        chosen = sql.SQL(", ").join(sql.SQL("md5({} || {})").format(self._salt, sql.Identifier(n)) if n in PRIVATE.get(table, []) else sql.Identifier(n) for n, _ in columns)
        where = {"parcels": " WHERE promise_date = ANY({})", "scans": " WHERE tracking_no IN (SELECT tracking_no FROM parcels WHERE promise_date = ANY({}))"}.get(table, "")
        return columns, self._copy_rows(sql.SQL("SELECT {} FROM {}").format(chosen, sql.Identifier(table)) + sql.SQL(where).format(days))
