"""GET /api/runs reads the worker's run history file. Offline, no database."""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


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


def test_default_path_points_at_the_worker_logs():
    from app.api.routes import runs

    assert runs.DEFAULT_HISTORY_PATH.parts[-3:] == ("automation", "logs", "run_history.json")
    assert (runs.DEFAULT_HISTORY_PATH.parents[2] / "worker").is_dir()
