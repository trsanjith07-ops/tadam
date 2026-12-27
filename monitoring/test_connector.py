"""Tests for the connector: every kind of change, the undo of each, private columns, and a login that can write.

They make real changes with Tadam's own code, in databases of their own on the same server. The demo data is never touched.
Run: docker compose -f docker-compose.yml -f monitoring/docker-compose.yml run --rm --build monitoring-tests"""
import os
from datetime import date, time, timedelta

DB = os.environ["DB_NAME"] = "tadam_monitoring_test"        # before Tadam's settings are read
os.environ["SEED_DAYS"] = "36"                              # five earlier values for the same weekday
os.environ["PLATFORM_DB_URL"] = os.environ["PLATFORM_DB_URL"].rsplit("/", 1)[0] + "/" + DB

import psycopg                                              # noqa: E402
import pytest                                               # noqa: E402
from psycopg.rows import dict_row                           # noqa: E402

from backend import settings, setup as seed                 # noqa: E402
from backend.services import office, pipeline, stations     # noqa: E402
from backend.services.day import add_run, close_day         # noqa: E402
from backend.clock import tick                              # noqa: E402
from faultline.connectors.base import NotAvailable, PlatformError  # noqa: E402
from faultline.fixes import propose                         # noqa: E402
from faultline.investigate import investigate               # noqa: E402
from tadam_connector import Connector                       # noqa: E402
from worker.runner import build_steps                       # noqa: E402

DRAFT = (settings.ROOT / "backend/schema/draft_parcel_promises.sql").read_text(encoding="utf-8")
OPS, ENG = "Meera Nair", "Arun Prakash"


def server(): return psycopg.connect(**settings.conninfo("postgres", "postgres"), autocommit=True)


@pytest.fixture(scope="session")
def base():
    names = (DB, DB + "_base")
    with server() as c:
        for name in names:
            c.execute(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)")
    seed.main()
    with server() as c:
        c.execute(f"ALTER DATABASE {DB} RENAME TO {DB}_base")
    yield
    with server() as c:
        for name in names:
            c.execute(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)")


class Company:
    """Tadam, as its staff use it."""

    def do(self, service, *args):
        with psycopg.connect(**settings.conninfo("tadam_app"), row_factory=dict_row) as c:
            return service(c, *args)

    def merge(self): self.do(stations.merge, "GDY", "VLC", "GVY", "Guindy Velachery", OPS)
    def promise(self, station, service, when): self.do(office.change_station, station, None, None, {service: time.fromisoformat(when)}, OPS)

    def deploy(self, sql, summary):
        self.do(lambda c: pipeline.deploy(c, "parcel_promises", sql, summary, pipeline.current(c, "parcel_promises")["version"], ENG))

    def run(self): assert build_steps(self.do(lambda c: add_run(c, c.execute("SELECT business_date AS d FROM app.company_clock").fetchone()["d"], "manual", ENG, tick(c))), settings.conninfo("tadam_pipeline"))
    def close(self): assert build_steps(self.do(close_day, OPS)["run_id"], settings.conninfo("tadam_pipeline"))


@pytest.fixture
def tadam(base):
    with server() as c:
        c.execute(f"DROP DATABASE IF EXISTS {DB} WITH (FORCE)")
        c.execute(f"CREATE DATABASE {DB} TEMPLATE {DB}_base")
    return Company()


def changes():
    with Connector() as c:
        fact = c.changes(date(2026, 1, 1), date(2028, 1, 1))
        assert "not available" not in fact.request
        return fact.result


def newest_change(): return changes()[-1]


def undo(change):
    with Connector() as c:
        return c.undo(change, [])[0]


def look(tmp_path):
    with Connector() as c:
        return investigate(c, c.main_metric, folder=tmp_path)


def blamed(report): return {s.change_ref for s in report.suspects if s.suspect_id in report.verdict.cause_ids}


# ---- What each change is called, and how it is undone

def test_every_seeded_change_has_a_kind(tadam):
    known = {"opening hours", "prices", "help texts", "staff users"}
    assert all(c["layer"] == "code" or c["target"] in known for c in changes())


def test_merge(tadam):
    tadam.merge()
    c = newest_change()
    assert (c["layer"], c["target"], c["old_code"]) == ("network", "scans.station_code GVY", "GDY")
    assert undo(c).params == ("GDY", "GVY") and undo(c).name == "scans"


def test_sql(tadam):
    with Connector() as c:
        first = c.code_that_ran()["parcel_promises"]
    tadam.deploy(DRAFT, "Simplify")
    c = newest_change()
    assert (c["layer"], c["target"], c["ran"]) == ("code", "parcel_promises", False)     # deployed, not run yet
    tadam.run()
    c = newest_change()
    assert c["ran"] is True and undo(c).sql == first and undo(c).version == 2


def test_promised_time(tadam):
    tadam.promise("KUK", "DAY", "04:00")
    c = newest_change()
    assert (c["layer"], c["target"]) == ("config", "delivery_promises.KUK.DAY.promised_time")
    assert (c["before_ref"], c["after_ref"]) == ("14:00", "04:00") and undo(c).params == ("14:00", "KUK", "DAY", "04:00")
    with Connector() as p:
        assert p.setting_now(undo(c).setting.file) == "04:00"


def test_promised_time_after_a_merge_belongs_to_the_first_old_code(tadam):
    tadam.merge()
    tadam.promise("GVY", "DAY", "15:00")
    c = newest_change()
    assert c["target"] == "delivery_promises.GDY.DAY.promised_time" and undo(c).params == ("14:00", "GDY", "DAY", "15:00")


def test_two_services_changed_to_the_same_time_stay_apart(tadam):
    tadam.promise("KUK", "SAVER", "14:00")
    tadam.do(office.change_station, "KUK", None, None, {"DAY": time(18), "SAVER": time(18)}, OPS)
    assert sorted(c["target"] for c in changes()[-2:]) == ["delivery_promises.KUK.DAY.promised_time", "delivery_promises.KUK.SAVER.promised_time"]
    assert len({c["ref"] for c in changes()}) == len(changes())


@pytest.mark.parametrize("change, target", [
    (lambda t: t.do(office.change_station, "KUK", time(7), None, {}, OPS), "opening hours"),
    (lambda t: (t.merge(), t.do(office.change_station, "GVY", time(7), None, {}, OPS)), "opening hours"),
    (lambda t: t.do(office.change_service, "DAY", {"base_paise": 9000}, OPS), "prices"),
    (lambda t: t.do(office.change_service, "DAY", {"days": 2}, OPS), "services.DAY")])
def test_other_settings_are_not_undone(tadam, change, target):
    change(tadam)
    assert newest_change()["layer"] == "config" and newest_change()["target"] == target and undo(newest_change()) is None


def test_closing_a_day_is_not_a_change(tadam):
    before = len(changes())
    tadam.close()
    assert len(changes()) == before


# ---- Whole investigations, with the replay in the sandbox

def test_harmless_changes_are_normal(tadam, tmp_path):
    tadam.merge(); tadam.close()
    assert look(tmp_path).detection.status == "normal"


def test_sql_alone_is_normal(tadam, tmp_path):
    tadam.deploy(DRAFT, "Simplify"); tadam.run()
    assert look(tmp_path).detection.status == "normal"


def test_merge_and_sql_together_are_proven(tadam, tmp_path):
    tadam.merge(); merge = newest_change()["ref"]
    tadam.close()
    tadam.do(office.change_station, "ANN", time(7), None, {}, OPS)      # an innocent change between them
    tadam.deploy(DRAFT, "Simplify"); draft = newest_change()["ref"]
    tadam.run()
    report = look(tmp_path)
    assert report.verdict.verdict == "PROVEN" and blamed(report) == {merge, draft}
    with Connector() as c:
        package = propose(c, report)
    assert package.chosen().title.startswith("Put back the SQL of parcel_promises")


def test_wrong_promised_time_is_proven_and_has_a_fix(tadam, tmp_path):
    tadam.promise("KUK", "DAY", "04:00"); wrong = newest_change()["ref"]
    tadam.run()
    report = look(tmp_path)
    assert report.verdict.verdict == "PROVEN" and blamed(report) == {wrong}
    with Connector() as c:
        assert propose(c, report).chosen().kind == "setting"


def test_a_corrected_time_is_never_blamed(tadam, tmp_path):
    """FAULTLINE cannot prove the later cause here, see PROBLEMS.md, number 1. It must not name a wrong one."""
    tadam.promise("KUK", "DAY", "04:00"); tadam.promise("KUK", "DAY", "14:00")
    tadam.promise("HEB", "DAY", "04:00"); wrong = newest_change()["ref"]
    tadam.run()
    report = look(tmp_path)
    assert report.detection.status == "incident" and blamed(report) <= {wrong}


# ---- What must never happen

def test_no_private_value_reaches_the_sandbox(tadam):
    with Connector() as c:
        day = max(date.fromisoformat(r["day"]) for r in c.metric_history(c.main_metric, 7).result)
        numbers = {r[0].encode() for r in c.conn.execute("SELECT tracking_no FROM parcels WHERE promise_date = %s", (day,))}
        copies = {t: b"".join(c.copy_table(t, [day, day - timedelta(7)])[1]) for t in ("parcels", "scans")}
        for table, copied in copies.items():
            cells = set(copied.replace(b"\t", b"\n").split(b"\n"))
            assert copied and not numbers & cells and b"scanner" not in copied and b"TDM" not in copied, table
        with pytest.raises(NotAvailable):
            c.copy_table("runs", [day])


def test_the_reader_cannot_see_people(tadam):
    with Connector() as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
        c.conn.execute("SELECT * FROM app.users")


def test_a_login_that_can_write_is_refused(tadam):
    s = settings.conninfo("tadam_app")
    with pytest.raises(PlatformError, match="can write"):
        Connector(psycopg.conninfo.make_conninfo(host=s["host"], port=s["port"], dbname=DB, user="tadam_app", password=s["password"]))
