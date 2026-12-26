"""The situations of section 7.7, in this order, on one fresh database."""
import psycopg
import pytest

from backend import settings
from backend.clock import tick
from backend.errors import ApiError
from backend.services.day import add_run, close_day
from backend.services.pipeline import current, deploy, try_sql
from backend.services.stations import merge

DRAFT = (settings.ROOT / "backend/schema/draft_parcel_promises.sql").read_text(encoding="utf-8")


def last_day(db):
    return db.execute("SELECT * FROM pipeline.daily_on_time ORDER BY day DESC LIMIT 1").fetchone()


def run_now(act, run_queue):
    act(lambda c: add_run(c, c.execute("SELECT business_date FROM app.company_clock").fetchone()["business_date"], "manual", "test", tick(c)))
    return run_queue()


def test_normal_days(db):
    days = db.execute("SELECT day, on_time_pct FROM pipeline.daily_on_time").fetchall()
    assert len(days) == 15 and all(94 <= d["on_time_pct"] <= 99 for d in days)


def test_first_versions_are_the_planned_sql(db):
    for path in (settings.ROOT / "worker/models").glob("*.sql"):
        now = db.execute("SELECT sql_text FROM pipeline.step_versions WHERE step=%s ORDER BY version DESC LIMIT 1", (path.stem[2:],)).fetchone()["sql_text"]
        assert now.endswith(path.read_text(encoding="utf-8").strip())


def test_history_agrees_with_the_settings_in_use(db):
    wrong = db.execute("""SELECT h.* FROM (SELECT DISTINCT ON (setting,item) * FROM ops.settings_history ORDER BY setting,item,id DESC) h
        LEFT JOIN ops.stations s ON s.station_code=h.item LEFT JOIN ops.services v ON v.service_code=h.item
        WHERE (setting='opens' AND new_value<>to_char(s.opens,'HH24:MI')) OR (setting='closes' AND new_value<>to_char(s.closes,'HH24:MI'))
           OR (setting='base_paise' AND new_value<>v.base_paise::text) OR (setting='per_500g_paise' AND new_value<>v.per_500g_paise::text)""").fetchall()
    assert not wrong
    assert db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"] >= 12


def test_draft_alone_changes_nothing(db, act, run_queue):
    before = last_day(db)
    assert try_sql("parcel_promises", DRAFT)["ok"]
    act(deploy, "parcel_promises", DRAFT, "Simplify the promise lookup", 1, "Arun Prakash")
    assert last_day(db) == before  # nothing is calculated until the next run
    assert run_now(act, run_queue) == [True]
    assert last_day(db) == before
    original = db.execute("SELECT sql_text FROM pipeline.step_versions WHERE step='parcel_promises' AND version=1").fetchone()["sql_text"]
    act(deploy, "parcel_promises", original, "Back to version 1", 2, "Arun Prakash")


def test_merge_alone_is_normal(db, act, run_queue):
    scans = db.execute("SELECT count(*) AS n FROM ops.scans WHERE station_code IN ('GDY','VLC')").fetchone()["n"]
    log = db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"]
    act(merge, "GDY", "VLC", "CHS", "Chennai South", "Meera Nair")
    assert db.execute("SELECT count(*) AS n FROM ops.change_log").fetchone()["n"] == log + 1
    assert db.execute("SELECT * FROM ops.delivery_promises WHERE station_code='CHS'").fetchall() == []
    assert db.execute("SELECT count(*) AS n FROM app.planned_scans WHERE station_code IN ('GDY','VLC')").fetchone()["n"] == 0
    act(close_day, "Meera Nair")
    assert run_queue() == [True]
    assert 94 <= last_day(db)["on_time_pct"] <= 99
    assert db.execute("SELECT count(*) AS n FROM ops.scans WHERE station_code IN ('GDY','VLC')").fetchone()["n"] == scans
    assert db.execute("SELECT count(*) AS n FROM ops.scans WHERE station_code='CHS'").fetchone()["n"] > 500


def test_merge_and_draft_then_back(db, act, run_queue):
    good = last_day(db)
    first = db.execute("SELECT min(run_id) AS r FROM pipeline.published_results WHERE day=%s", (good["day"],)).fetchone()["r"]
    act(deploy, "parcel_promises", DRAFT, "Simplify the promise lookup", 3, "Arun Prakash")
    assert run_now(act, run_queue) == [True]
    bad = last_day(db)
    print("merged and draft:", bad)
    assert 83 <= bad["on_time_pct"] <= 91
    kept = db.execute("SELECT on_time_pct FROM pipeline.published_results WHERE run_id=%s AND day=%s", (first, good["day"])).fetchone()
    assert kept["on_time_pct"] == good["on_time_pct"]
    original = db.execute("SELECT sql_text FROM pipeline.step_versions WHERE step='parcel_promises' AND version=1").fetchone()["sql_text"]
    act(deploy, "parcel_promises", original, "Back to version 1", 4, "Arun Prakash")
    run_now(act, run_queue)
    assert last_day(db) == good


def test_a_failed_step_keeps_the_last_good_tables(db, act, run_queue):
    good = last_day(db)
    db.execute("INSERT INTO pipeline.step_versions VALUES ('parcel_promises',6,'SELECT 1/0 AS x','-','broken','test',now())")
    assert run_now(act, run_queue) == [False]
    assert last_day(db) == good
    run = db.execute("SELECT * FROM pipeline.runs ORDER BY run_id DESC LIMIT 1").fetchone()
    steps = [s["status"] for s in db.execute("SELECT status FROM pipeline.step_runs JOIN pipeline.steps USING (step) WHERE run_id=%s ORDER BY position", (run["run_id"],))]
    assert run["status"] == "failed" and steps == ["success", "success", "failed", "skipped", "skipped"]


@pytest.mark.parametrize("text", ["SELECT 1; SELECT 2", "DELETE FROM ops.scans", "SELECT * FROM app.users", "SELECT tracking_no FROM ops.parcels", "SELECT 1) x; DROP TABLE pipeline.runs; --", ""])
def test_check_refuses(text):
    if text:
        assert not try_sql("parcel_promises", text)["ok"]
    else:
        with pytest.raises(ApiError):
            try_sql("parcel_promises", text)


def test_deploy_after_somebody_else(act):
    with pytest.raises(ApiError) as e:
        act(deploy, "clean_scans", "SELECT 1", "x", 1, "Arun Prakash")
    assert e.value.code == "conflict"


def test_day_cannot_close_while_a_run_is_open(act, run_queue, db):
    before = db.execute("SELECT * FROM app.company_clock").fetchone()
    act(close_day, "Meera Nair")
    after = db.execute("SELECT * FROM app.company_clock").fetchone()
    assert (after["business_date"] - before["business_date"]).days == 1 and after["company_time"] > before["company_time"]
    with pytest.raises(ApiError) as e:
        act(close_day, "Meera Nair")
    assert e.value.code == "conflict"
    assert db.execute("SELECT * FROM app.company_clock").fetchone() == after


def test_clock_never_goes_back(act):
    times = [act(tick) for _ in range(5)]
    assert all((b - a).total_seconds() >= 60 for a, b in zip(times, times[1:]))


@pytest.mark.parametrize("change", [("GDY", "ANN", "XYZ"), ("ANN", "KOR", "XYZ"), ("ANN", "ANN", "XYZ"), ("ANN", "SCS", "XYZ"), ("KOR", "HEB", "abc"), ("KOR", "HEB", "GDY")])
def test_merges_that_are_not_allowed(act, change):
    with pytest.raises(ApiError):
        act(merge, *change, "Name", "Meera Nair")


@pytest.mark.parametrize("login,statement", [
    ("tadam_reader", "SELECT 1 FROM app.users"), ("tadam_reader", "DELETE FROM ops.scans"), ("tadam_reader", "INSERT INTO ops.services VALUES ('X','X',1,1,1)"),
    ("tadam_reader", "CREATE TABLE pipeline.x (a int)"), ("tadam_pipeline", "SELECT 1 FROM app.bookings"), ("tadam_pipeline", "UPDATE ops.parcels SET weight_g=1"),
    ("tadam_app", "UPDATE pipeline.runs SET status='success'"), ("postgres", "DELETE FROM pipeline.published_results"), ("postgres", "UPDATE pipeline.step_versions SET summary='x'"),
    ("postgres", "TRUNCATE ops.change_log"), ("postgres", "UPDATE ops.settings_history SET item='x'")])
def test_refused(fresh, login, statement):
    with psycopg.connect(**settings.conninfo(login)) as c, pytest.raises(psycopg.Error):
        c.execute(statement)


def test_reader_sees_tables_made_later(fresh):
    with psycopg.connect(**settings.conninfo("tadam_reader")) as c:
        assert c.execute("SELECT count(*) FROM pipeline.delivery_results").fetchone()[0] > 0


@pytest.mark.parametrize("read", ["dashboard", "station_list", "examples", "company"])
def test_pages_can_be_read_while_a_run_replaces_its_tables(site, read):
    """A run takes delivery_results first and daily_on_time second. A page that takes them the other way round would end in a deadlock."""
    from threading import Thread

    from backend.services import office
    from psycopg.rows import dict_row
    call = {"dashboard": office.dashboard, "station_list": office.station_list, "examples": None, "company": None}[read]
    result = []

    def reader():
        if call:
            with psycopg.connect(**settings.conninfo("tadam_app"), row_factory=dict_row) as c:
                try:
                    result.append(bool(call(c)))
                except psycopg.Error as e:
                    result.append(type(e).__name__)
        else:
            result.append(site.get({"examples": "/api/v1/track/examples", "company": "/api/v1/company"}[read]).status_code == 200)

    with psycopg.connect(**settings.conninfo("postgres")) as run:
        run.execute("LOCK TABLE pipeline.delivery_results IN ACCESS EXCLUSIVE MODE")
        t = Thread(target=reader)
        t.start()
        t.join(0.7)  # the page is now waiting for the run, or is already finished
        run.execute("LOCK TABLE pipeline.daily_on_time IN ACCESS EXCLUSIVE MODE")
    t.join(10)
    assert result == [True]
