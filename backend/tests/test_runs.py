"""GET /api/runs reads the worker's run history file and the run_history table.

Offline: the table is always a stand-in, never a real database.
"""

import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@pytest.fixture(autouse=True)
def _no_table(monkeypatch):
    """By default the table can't be read (no DATABASE_URL, or migration 006 missing)."""
    from app.api.routes import runs

    monkeypatch.setattr(runs.db, "is_configured", lambda: False)


def _table(monkeypatch, rows=None, error=None):
    """Stand in for public.run_history: these rows, or this error."""
    from app.api.routes import runs

    def fetch_all(sql, params=None):
        if error:
            raise error
        return [{"entry": row} for row in rows or []][: params[0]]

    monkeypatch.setattr(runs.db, "is_configured", lambda: True)
    monkeypatch.setattr(runs.db, "fetch_all", fetch_all)


def _client():
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app)


def _use(monkeypatch, path):
    from app.api.routes import runs

    monkeypatch.setattr(runs, "history_path", lambda: path)


RUN = {"started_at": "2026-12-05T03:18:57+00:00", "finished_at": "2026-12-05T03:20:32+00:00", "seconds": 95,
       "live": True, "result": "ok", "failure": "", "found": 230, "kept": 180, "new_jobs": 12,
       "email": "sent", "emailed_jobs": 5, "emailed_news": 2, "upcoming": 1, "follow_ups": 0}


def test_missing_file_means_no_history_yet(monkeypatch, tmp_path):
    _use(monkeypatch, tmp_path / "run_history.json")
    body = _client().get("/api/runs").json()
    assert body == {"runs": [], "count": 0, "available": False}


def test_runs_newest_first_with_limit(monkeypatch, tmp_path):
    path = tmp_path / "run_history.json"
    failed = dict(RUN, result="failed", failure="database unreachable", email="not sent (database unreachable)")
    path.write_text(json.dumps({"version": 1, "runs": [failed, RUN, RUN]}), encoding="utf-8")
    _use(monkeypatch, path)
    body = _client().get("/api/runs", params={"limit": 2}).json()
    assert body["available"] is True and body["count"] == 2
    assert body["runs"][0]["result"] == "failed" and body["runs"][0]["failure"] == "database unreachable"
    assert body["runs"][1]["new_jobs"] == 12 and body["runs"][1]["email"] == "sent"


def test_broken_or_odd_entries_are_skipped(monkeypatch, tmp_path):
    path = tmp_path / "run_history.json"
    _use(monkeypatch, path)
    path.write_text("{oops", encoding="utf-8")
    assert _client().get("/api/runs").json()["available"] is False

    long_failure = dict(RUN, result="failed", failure="x" * 1000)
    path.write_text(json.dumps({"runs": [RUN, "junk", {"result": "weird"}, {"no": "result"}, long_failure]}),
                    encoding="utf-8")
    body = _client().get("/api/runs").json()
    assert body["count"] == 2
    assert len(body["runs"][1]["failure"]) == 300


def test_limit_is_validated(monkeypatch, tmp_path):
    _use(monkeypatch, tmp_path / "run_history.json")
    assert _client().get("/api/runs", params={"limit": 0}).status_code == 422
    assert _client().get("/api/runs", params={"limit": 31}).status_code == 422


def test_hosted_api_reads_the_table(monkeypatch, tmp_path):
    """On Vercel there is no history file: the table answers on its own."""
    _use(monkeypatch, tmp_path / "missing.json")
    older = dict(RUN, started_at="2026-12-04T13:30:00+00:00", new_jobs=3)
    _table(monkeypatch, rows=[RUN, older, {"result": "weird"}])
    body = _client().get("/api/runs").json()
    assert body["available"] is True and body["count"] == 2
    assert [run["new_jobs"] for run in body["runs"]] == [12, 3]


def test_file_and_table_are_merged_by_start_time(monkeypatch, tmp_path):
    """The file has the newest run (even one the database missed); the table adds older ones."""
    path = tmp_path / "run_history.json"
    db_down = dict(RUN, started_at="2026-12-05T13:30:00+00:00", result="failed",
                   failure="database unreachable", email="not sent (database unreachable)")
    path.write_text(json.dumps({"runs": [db_down, RUN]}), encoding="utf-8")
    _use(monkeypatch, path)
    older = dict(RUN, started_at="2026-12-04T13:30:00+00:00", new_jobs=3)
    _table(monkeypatch, rows=[dict(RUN, new_jobs=99), older])  # RUN again: the file's copy wins
    body = _client().get("/api/runs").json()
    assert [run["started_at"][:13] for run in body["runs"]] == ["2026-12-05T13", "2026-12-05T03", "2026-12-04T13"]
    assert body["runs"][0]["result"] == "failed" and body["runs"][1]["new_jobs"] == 12
    assert _client().get("/api/runs", params={"limit": 2}).json()["count"] == 2


def test_a_table_error_falls_back_to_the_file(monkeypatch, tmp_path):
    path = tmp_path / "run_history.json"
    path.write_text(json.dumps({"runs": [RUN]}), encoding="utf-8")
    _use(monkeypatch, path)
    _table(monkeypatch, error=RuntimeError("relation public.run_history does not exist"))
    body = _client().get("/api/runs").json()
    assert body["available"] is True and body["count"] == 1

    _use(monkeypatch, tmp_path / "missing.json")
    assert _client().get("/api/runs").json() == {"runs": [], "count": 0, "available": False}


def test_default_path_points_at_the_worker_logs():
    from app.api.routes import runs

    assert runs.DEFAULT_HISTORY_PATH.parts[-3:] == ("automation", "logs", "run_history.json")
    assert (runs.DEFAULT_HISTORY_PATH.parents[2] / "worker").is_dir()
