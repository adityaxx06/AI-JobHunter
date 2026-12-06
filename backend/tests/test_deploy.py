"""Deployment settings: the Vercel entry point, API docs on/off, allowed origins. Offline."""

import importlib.util
import os
import sys

from fastapi.testclient import TestClient

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)
REPO_ROOT = os.path.dirname(BACKEND)


def test_vercel_entry_serves_the_same_app():
    spec = importlib.util.spec_from_file_location("vercel_entry", os.path.join(REPO_ROOT, "api", "index.py"))
    entry = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(entry)

    from app.main import app

    assert entry.app is app
    assert TestClient(entry.app).get("/api/health").json() == {"status": "ok", "service": "AI-JobHunter API"}


def test_api_docs_can_be_switched_off():
    from fastapi import FastAPI

    from app.main import docs_settings

    hidden = TestClient(FastAPI(**docs_settings(False)))
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert hidden.get(path).status_code == 404
    shown = TestClient(FastAPI(**docs_settings(True)))
    assert shown.get("/openapi.json").status_code == 200
    assert shown.get("/docs").status_code == 200


def test_allowed_origins_ignore_spaces_and_trailing_slashes():
    from app.main import allowed_origins

    assert allowed_origins("https://jobs.example.app/, http://localhost:3000 ,") == [
        "https://jobs.example.app",
        "http://localhost:3000",
    ]
    assert allowed_origins("") == []


def test_runtime_requirements_are_shared():
    """Vercel installs the root requirements.txt; the backend's file must include it."""
    with open(os.path.join(BACKEND, "requirements.txt"), encoding="utf-8") as handle:
        backend = handle.read()
    with open(os.path.join(REPO_ROOT, "requirements.txt"), encoding="utf-8") as handle:
        runtime = handle.read()
    assert "-r ../requirements.txt" in backend
    packages = [line.split("==")[0] for line in runtime.splitlines() if line and not line.startswith("#")]
    assert "fastapi" in packages and "pytest" not in packages
