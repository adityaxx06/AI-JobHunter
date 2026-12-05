"""Pytest path bootstrap: repo root on sys.path (namespace packages)."""

import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))


@pytest.fixture(autouse=True)
def _private_run_history(tmp_path, monkeypatch):
    """Tests never touch the real automation/logs/run_history.json."""
    monkeypatch.setenv("RUN_HISTORY_PATH", str(tmp_path / "run_history.json"))
