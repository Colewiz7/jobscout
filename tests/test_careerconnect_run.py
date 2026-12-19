"""The scout run with Career Connect mail in the bucket. Needs a Postgres."""
import argparse
import os
import pathlib

import pytest

from jobscout import __main__ as cli
from jobscout import db as database
from jobscout.sources import careerconnect, r2
from jobscout.sources.careerconnect import FAILED, INBOX, PROCESSED

from test_db import conn  # noqa: F401 - shared schema reset fixture
from test_r2_drain import BROKEN, CONFIRMATION, FIXTURE, FakeBucket

DSN = os.environ.get("JOBSCOUT_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="JOBSCOUT_TEST_DSN not set")

ROOT = pathlib.Path(__file__).resolve().parents[1]


@pytest.fixture
def run(monkeypatch):
    def go(bucket, ntfy=("http://ntfy.invalid", "t")):
        monkeypatch.setenv("DATABASE_URL", DSN)
        for name, value in zip(("NTFY_URL", "NTFY_TOPIC"), ntfy):
            if value:
                monkeypatch.setenv(name, value)
            else:
                monkeypatch.delenv(name, raising=False)
        monkeypatch.setattr(cli.simplify, "fetch", lambda fetcher: {})
        monkeypatch.setattr(cli.boards_source, "fetch", lambda *a, **k: ([], set()))
        monkeypatch.setattr(cli.notify, "push", lambda *a, **k: go.pushed.append(a) or True)
        monkeypatch.setattr(r2.Bucket, "from_env", classmethod(lambda cls, client=None, get_timeout=None: go.timeouts.append(get_timeout) or bucket))
        return cli.main(["--config", str(ROOT / "config" / "filters.yaml"), "run"])

    go.pushed = []
    go.timeouts = []
    return go


def _rows(conn):
    with conn.cursor() as cur:
        cur.execute("select count(*) as n from postings where source = 'careerconnect'")
        return cur.fetchone()["n"]


def test_every_job_is_stored_and_misses_are_archived_not_dropped(conn, run):
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
    assert run(bucket) == 0
    assert _rows(conn) == 17
    assert PROCESSED + "alert.eml" in bucket.objects
    with conn.cursor() as cur:
        cur.execute("select count(*) as n from application_states where status = 'archived' and notes like 'Held back:%'")
        assert cur.fetchone()["n"] == 11


def test_a_clean_run_exits_zero_and_a_repeat_alert_adds_nothing(conn, run):
    bucket = FakeBucket({INBOX + "a.eml": FIXTURE, INBOX + "b.eml": FIXTURE})
    assert run(bucket) == 0
    assert _rows(conn) == 17


def test_a_failed_list_exits_nonzero(conn, run):
    class NoList(FakeBucket):
        def keys(self, prefix):
            raise r2.R2Error("listing returned 403")

    assert run(NoList({})) == cli.EXIT_MAIL


def test_a_read_error_exits_nonzero_but_good_alerts_still_land(conn, run):
    class Flaky(FakeBucket):
        def get(self, key):
            if "bad" in key:
                raise OSError("read failed")
            return super().get(key)

    bucket = Flaky({INBOX + "bad.eml": b"x", INBOX + "good.eml": FIXTURE})
    assert run(bucket) == cli.EXIT_MAIL
    assert _rows(conn) == 17
    assert INBOX + "bad.eml" in bucket.objects


def test_many_parse_failures_exit_nonzero(conn, run):
    bucket = FakeBucket({INBOX + ("%d.eml" % n): BROKEN for n in range(3)} | {INBOX + "ok.eml": FIXTURE})
    assert run(bucket) == cli.EXIT_MAIL
    assert len([k for k in bucket.objects if k.startswith(FAILED) and not k.endswith(".reason.txt")]) == 3
    assert _rows(conn) == 17


def test_off_mode_leaves_everything_in_place(conn, run, monkeypatch):
    monkeypatch.setenv("CAREERCONNECT_DRAIN_MODE", "off")
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
    assert run(bucket) == 0
    assert _rows(conn) == 0 and INBOX + "alert.eml" in bucket.objects


def test_dry_run_writes_nothing(conn, run, monkeypatch):
    monkeypatch.setenv("CAREERCONNECT_DRAIN_MODE", "dry-run")
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE, INBOX + "c.eml": CONFIRMATION})
    assert run(bucket) == 0
    assert _rows(conn) == 0 and bucket.moves == []


def test_held_jobs_are_never_queued_for_a_push(conn, run):
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
    run(bucket)
    with conn.cursor() as cur:
        cur.execute("select count(*) as n from postings p join application_states s using (dedupe_key) where s.status = 'archived' and p.notified_at is null")
        assert cur.fetchone()["n"] == 0


def test_a_clean_run_does_push_kept_jobs(conn, run):
    # control: spy sees pushes
    assert run(FakeBucket({INBOX + "alert.eml": FIXTURE})) == 0
    assert run.pushed


def test_a_failing_hold_stores_nothing_sends_nothing_and_exits_nonzero(conn, run, monkeypatch):
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})

    def boom(cur, held):
        raise RuntimeError("hold failed")

    monkeypatch.setattr(database, "_hold", boom)
    assert run(bucket) == cli.EXIT_MAIL
    assert _rows(conn) == 0 and run.pushed == []
    assert INBOX + "alert.eml" in bucket.objects


def test_a_zero_limit_processes_nothing_and_exits_nonzero(conn, run, monkeypatch):
    monkeypatch.setenv("CAREERCONNECT_DRAIN_LIMIT", "0")
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
    assert run(bucket) == cli.EXIT_MAIL
    assert _rows(conn) == 0 and INBOX + "alert.eml" in bucket.objects


def test_an_unknown_mode_processes_nothing_and_exits_nonzero(conn, run, monkeypatch):
    monkeypatch.setenv("CAREERCONNECT_DRAIN_MODE", "maybe")
    bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
    assert run(bucket) == cli.EXIT_MAIL
    assert _rows(conn) == 0


def test_the_run_gives_the_bucket_the_short_read_timeout(conn, run, monkeypatch):
    monkeypatch.setenv("CAREERCONNECT_R2_TIMEOUT_SECONDS", "3.5")
    run(FakeBucket({}))
    assert run.timeouts == [3.5]


def test_a_second_run_exits_clean_while_the_lock_is_held(conn, run):
    holder = database.connect(DSN)
    try:
        assert database.try_scout_lock(holder)
        bucket = FakeBucket({INBOX + "alert.eml": FIXTURE})
        assert run(bucket) == 0
        assert _rows(conn) == 0
        assert INBOX + "alert.eml" in bucket.objects
    finally:
        holder.close()
    assert run(bucket) == 0
    assert _rows(conn) == 17


def test_the_lock_frees_when_the_run_ends(conn, run):
    assert run(FakeBucket({})) == 0
    other = database.connect(DSN)
    try:
        assert database.try_scout_lock(other)
    finally:
        other.close()


def _runs(conn):
    with conn.cursor() as cur:
        cur.execute("select * from scout_runs order by id")
        return cur.fetchall()


def test_a_run_is_recorded_with_its_result(conn, run, monkeypatch):
    monkeypatch.setenv("JOBSCOUT_JOB_NAME", "scout-pod")
    assert run(FakeBucket({INBOX + "a.eml": FIXTURE})) == 0
    (row,) = _runs(conn)
    assert row["trigger"] == "scheduled"
    assert row["exit_code"] == 0
    assert row["finished_at"] is not None
    assert row["new_rows"] == 17
    assert row["job_name"] == "scout-pod"


def test_the_manual_trigger_comes_from_the_environment(conn, run, monkeypatch):
    monkeypatch.setenv("JOBSCOUT_RUN_TRIGGER", "manual")
    monkeypatch.setenv("JOBSCOUT_JOB_NAME", "manual-job")
    assert run(FakeBucket({})) == 0
    (row,) = _runs(conn)
    assert (row["trigger"], row["job_name"]) == ("manual", "manual-job")


def test_a_failing_exit_code_is_recorded(conn, run):
    class NoList(FakeBucket):
        def keys(self, prefix):
            raise r2.R2Error("listing returned 403")

    assert run(NoList({})) == cli.EXIT_MAIL
    (row,) = _runs(conn)
    assert row["exit_code"] == cli.EXIT_MAIL
    assert row["finished_at"] is not None


def test_a_crash_is_recorded_as_a_failure(conn, run, monkeypatch):
    def crash(*a, **k):
        raise RuntimeError("source blew up")

    monkeypatch.setattr(cli, "_run", crash)
    with pytest.raises(RuntimeError):
        run(FakeBucket({}))
    (row,) = _runs(conn)
    assert row["exit_code"] == 1
    assert row["finished_at"] is not None


def test_a_failed_record_write_does_not_fail_the_run(conn, run, monkeypatch, caplog):
    def broken(*a, **k):
        raise database.psycopg.OperationalError("table is gone")

    monkeypatch.setattr(database, "start_scout_run", broken)
    monkeypatch.setattr(database, "finish_scout_run", broken)
    assert run(FakeBucket({INBOX + "a.eml": FIXTURE})) == 0
    assert _rows(conn) == 17
    assert "could not record the run" in caplog.text
    assert _runs(conn) == []


def test_a_manual_scout_finishes_the_row_the_dashboard_reserved(conn, run, monkeypatch):
    reserved = database.claim_manual_scan(conn, "jobscout-manual-abc")["id"]
    monkeypatch.setenv("JOBSCOUT_RUN_TRIGGER", "manual")
    monkeypatch.setenv("JOBSCOUT_JOB_NAME", "jobscout-manual-abc")
    assert run(FakeBucket({})) == 0
    (row,) = _runs(conn)
    assert row["id"] == reserved and row["finished_at"] is not None and row["exit_code"] == 0


def test_a_manual_scout_that_loses_the_lock_records_a_skip_not_a_success(conn, run, monkeypatch):
    reserved = database.claim_manual_scan(conn, "jobscout-manual-abc")["id"]
    monkeypatch.setenv("JOBSCOUT_RUN_TRIGGER", "manual")
    monkeypatch.setenv("JOBSCOUT_JOB_NAME", "jobscout-manual-abc")
    holder = database.connect(DSN)
    try:
        assert database.try_scout_lock(holder)
        assert run(FakeBucket({})) == 0
    finally:
        holder.close()
    (row,) = _runs(conn)
    assert row["id"] == reserved and row["exit_code"] == 0
    assert row["note"] == database.SKIPPED_NOTE and row["new_rows"] is None


def test_a_scheduled_scout_that_loses_the_lock_records_nothing(conn, run):
    holder = database.connect(DSN)
    try:
        assert database.try_scout_lock(holder)
        assert run(FakeBucket({})) == 0
    finally:
        holder.close()
    assert _runs(conn) == []


def test_a_manual_scout_without_a_job_name_adopts_the_open_reservation(conn, run, monkeypatch):
    reserved = database.claim_manual_scan(conn, "jobscout-manual-abc")["id"]
    monkeypatch.setenv("JOBSCOUT_RUN_TRIGGER", "manual")
    monkeypatch.delenv("JOBSCOUT_JOB_NAME", raising=False)
    assert run(FakeBucket({})) == 0
    (row,) = _runs(conn)
    assert row["id"] == reserved and row["finished_at"] is not None


def _state(conn, key):
    with conn.cursor() as cur:
        cur.execute("select status, notes from application_states where dedupe_key = %s", (key,))
        return cur.fetchone()


def test_release_held_returns_jobs_that_pass_the_current_filters(conn, monkeypatch):
    from jobscout.models import Posting

    monkeypatch.setenv("DATABASE_URL", DSN)
    software = Posting(source="careerconnect", company="Paychex", title="Software Engineer Intern (Spring 2027)",
                       location="Rochester, New York, United States", url="https://x/1", provider_id="careerconnect:a1")
    civil = Posting(source="careerconnect", company="AECOM", title="Structural Engineering Intern",
                    location="Rochester, New York, United States", url="https://x/2", provider_id="careerconnect:a2")
    rescued = Posting(source="careerconnect", company="Apple", title="Software Engineering Undergrad Co-op (Spring-Summer 2027)",
                      location="Cupertino, California, United States", url="https://x/3", provider_id="careerconnect:a3")
    why = "title is not this kind of work"
    database.upsert_open(conn, [software, civil, rescued], held={p.dedupe_key: why for p in (software, civil, rescued)})
    database.save_application_state(conn, rescued.dedupe_key, "queued", "Held back: " + why)

    config = str(ROOT / "config" / "filters.yaml")
    assert cli.main(["--config", config, "release-held", "--dry-run"]) == 0
    assert _state(conn, software.dedupe_key)["status"] == "archived"

    assert cli.main(["--config", config, "release-held"]) == 0
    assert dict(_state(conn, software.dedupe_key)) == {"status": "new", "notes": ""}
    assert _state(conn, civil.dedupe_key)["status"] == "archived"
    assert _state(conn, rescued.dedupe_key)["status"] == "queued"     # moved by hand, left alone
    with conn.cursor() as cur:
        cur.execute("select from_status, to_status from application_status_history where dedupe_key = %s order by id desc limit 1", (software.dedupe_key,))
        assert dict(cur.fetchone()) == {"from_status": "archived", "to_status": "new"}
        cur.execute("select notified_at is not null as quiet from postings where dedupe_key = %s", (software.dedupe_key,))
        assert cur.fetchone()["quiet"]          # released, never pushed


def test_no_ntfy_at_all_still_scores_and_pushes_nothing(conn, run):
    assert run(FakeBucket({INBOX + "a.eml": FIXTURE}), ntfy=(None, None)) == 0
    assert run.pushed == []
    with conn.cursor() as cur:
        cur.execute("select count(*) as n from postings where source = 'careerconnect' and score is not null")
        assert cur.fetchone()["n"] > 0


def test_turning_ntfy_on_later_does_not_push_the_backlog(conn, run):
    assert run(FakeBucket({INBOX + "a.eml": FIXTURE}), ntfy=(None, None)) == 0
    assert run(FakeBucket({})) == 0
    assert run.pushed == []


def test_half_an_ntfy_setup_still_fails_the_run(conn, run):
    assert run(FakeBucket({INBOX + "a.eml": FIXTURE}), ntfy=("http://ntfy.invalid", None)) == 4
    assert run.pushed == []
