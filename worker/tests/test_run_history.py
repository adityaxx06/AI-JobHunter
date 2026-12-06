"""Run history file for the dashboard's run status. Offline."""

import json
from datetime import datetime, timedelta, timezone

import pytest

from worker.pipelines import run_history
from worker.pipelines.daily import DailyResult

NOW = datetime(2026, 12, 5, 3, 18, 57, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def _no_real_database(monkeypatch):
    """These tests never reach a real database, whatever the environment holds."""
    monkeypatch.delenv("DATABASE_URL", raising=False)


def _result(**kw):
    base = dict(live=True, started_at=NOW, discovered=230, kept=180, persisted={"inserted": 12, "updated": 40},
                digest_jobs=5, digest_news=2, digest_upcoming=1, digest_follow_ups=1,
                email_status="sent to 1 recipient(s)")
    base.update(kw)
    return DailyResult(**base)


def test_entry_keeps_counts_and_fixed_words_only():
    entry = run_history.entry_from_result(_result(), finished_at=NOW + timedelta(seconds=95))
    assert entry == {
        "started_at": "2026-12-05T03:18:57+00:00", "finished_at": "2026-12-05T03:20:32+00:00", "seconds": 95,
        "live": True, "result": "ok", "failure": "", "found": 230, "kept": 180, "new_jobs": 12,
        "email": "sent", "emailed_jobs": 5, "emailed_news": 2, "upcoming": 1, "follow_ups": 1,
    }


def test_nothing_counts_as_emailed_unless_the_email_went_out():
    entry = run_history.entry_from_result(_result(email_status="not sent (nothing new)"), finished_at=NOW)
    assert entry["email"] == "not sent (nothing new)"
    assert entry["emailed_jobs"] == entry["emailed_news"] == entry["upcoming"] == entry["follow_ups"] == 0


@pytest.mark.parametrize("status, expected", [
    ("sent to 2 recipient(s)", "sent"),
    ("send failed: 535 auth failed for someone@example.com", "send failed"),
    ("dry run — not sent (open the preview file to see it)", "not sent (dry run)"),
    ("not sent (database unreachable)", "not sent (database unreachable)"),
    ("not sent (missing SMTP_PASSWORD)", "not sent (missing SMTP_PASSWORD)"),
    ("something unexpected", "not sent"),
    ("", ""),
])
def test_email_status_is_reduced_to_a_safe_phrase(status, expected):
    assert run_history.email_summary(status) == expected


def test_failed_and_crashed_runs():
    failed = run_history.entry_from_result(
        _result(failed=True, failure="database unreachable after waiting about 4 minutes",
                email_status="not sent (database unreachable)", persisted={}), finished_at=NOW)
    assert failed["result"] == "failed" and failed["failure"].startswith("database unreachable")
    assert failed["new_jobs"] == 0

    crash = run_history.crash_entry(RuntimeError("password=secret in a DSN"), NOW, live=True,
                                    finished_at=NOW + timedelta(seconds=3))
    assert crash["result"] == "crashed" and "RuntimeError" in crash["failure"]
    assert "secret" not in json.dumps(crash)


def test_record_keeps_newest_first_and_trims(tmp_path):
    path = str(tmp_path / "logs" / "run_history.json")  # folder is created
    for index in range(run_history.MAX_RUNS + 5):
        assert run_history.record_run({"n": index}, path)
    runs = run_history.load_runs(path)
    assert len(runs) == run_history.MAX_RUNS
    assert runs[0] == {"n": run_history.MAX_RUNS + 4}
    assert not [p for p in (tmp_path / "logs").iterdir() if p.suffix == ".tmp"]


def test_bad_files_never_break_a_run(tmp_path):
    path = tmp_path / "run_history.json"
    assert run_history.load_runs(str(path)) == []
    path.write_text("{not json", encoding="utf-8")
    assert run_history.load_runs(str(path)) == []
    assert run_history.record_run({"n": 1}, str(path))  # replaces the broken file
    assert run_history.load_runs(str(path)) == [{"n": 1}]
    path.write_text(json.dumps({"runs": [{"n": 2}, "junk", 3]}), encoding="utf-8")
    assert run_history.load_runs(str(path)) == [{"n": 2}]
    assert run_history.record_run({"n": 3}, str(tmp_path)) is False  # a folder, not a file


def test_daily_command_records_each_run(monkeypatch, tmp_path, capsys):
    from worker import main as cli
    from worker.pipelines import daily as daily_module

    path = tmp_path / "history.json"
    monkeypatch.setenv("RUN_HISTORY_PATH", str(path))
    copies = []
    monkeypatch.setattr(run_history, "save_to_database", lambda runs=None: copies.append(runs) or True)

    monkeypatch.setattr(daily_module, "run_daily", lambda **kw: _result(started_at=datetime.now(timezone.utc)))
    cli._run_daily(["--daily", "--live"])
    assert run_history.load_runs(str(path))[0]["result"] == "ok"
    assert len(copies) == 1  # copied to the database after the file

    def boom(**kw):
        raise ValueError("bad")

    monkeypatch.setattr(daily_module, "run_daily", boom)
    with pytest.raises(ValueError):
        cli._run_daily(["--daily"])
    latest = run_history.load_runs(str(path))[0]
    assert latest["result"] == "crashed" and latest["live"] is False
    assert len(copies) == 2  # a crash is copied too
    capsys.readouterr()


class _FakeDb:
    """Stands in for worker.db.client: records statements, or fails on demand."""

    def __init__(self, configured=True, error=None):
        self.configured, self.error, self.statements = configured, error, []

    def is_configured(self):
        return self.configured

    def transaction(self):
        fake = self

        class _Cursor:
            def execute(self, sql, params):
                fake.statements.append((sql, params))

        class _Transaction:
            def __enter__(self):
                if fake.error:
                    raise fake.error
                return _Cursor()

            def __exit__(self, *exc):
                return False

        return _Transaction()


def _use_db(monkeypatch, fake):
    from worker.db import client

    monkeypatch.setattr(client, "is_configured", fake.is_configured)
    monkeypatch.setattr(client, "transaction", fake.transaction)


def test_newest_runs_are_copied_to_the_database(monkeypatch, tmp_path):
    fake = _FakeDb()
    _use_db(monkeypatch, fake)
    runs = [{"started_at": f"2026-12-05T03:{n:02d}:00+00:00", "finished_at": None, "result": "ok"}
            for n in range(run_history.MAX_RUNS + 5)]
    runs.insert(1, {"result": "ok"})  # no start time: skipped
    assert run_history.save_to_database(runs) is True
    assert len(fake.statements) == run_history.MAX_RUNS - 1
    sql, params = fake.statements[0]
    assert "ON CONFLICT (started_at) DO NOTHING" in sql  # older copies stay as they are
    assert params[0] == "2026-12-05T03:00:00+00:00" and json.loads(params[2])["result"] == "ok"

    # With no list given it copies what the history file holds.
    path = tmp_path / "history.json"
    monkeypatch.setenv("RUN_HISTORY_PATH", str(path))
    run_history.record_run(runs[0], str(path))
    fake.statements.clear()
    assert run_history.save_to_database() is True and len(fake.statements) == 1


def test_database_copy_never_breaks_a_run(monkeypatch):
    run = [{"started_at": "2026-12-05T03:00:00+00:00"}]
    assert run_history.save_to_database(run) is False  # DATABASE_URL not set

    _use_db(monkeypatch, _FakeDb(configured=False))
    assert run_history.save_to_database(run) is False

    class UndefinedTable(Exception):  # what psycopg raises before migration 006
        pass

    for error in (UndefinedTable("relation does not exist"), TimeoutError("pool timeout")):
        _use_db(monkeypatch, _FakeDb(error=error))
        assert run_history.save_to_database(run) is False
    _use_db(monkeypatch, _FakeDb())
    assert run_history.save_to_database([]) is False  # nothing to copy
