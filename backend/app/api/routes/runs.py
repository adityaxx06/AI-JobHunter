"""Daily-run status: ``GET /api/runs`` (read-only).

The worker writes ``automation/logs/run_history.json`` after every daily run
and then copies its newest entries into public.run_history (migration 006).
This route reads both and merges them by start time:

- On the computer that runs the worker the file is there, so the dashboard
  can still say "the last run failed: database unreachable" while the
  database is down.
- A hosted API (Vercel) has no such file and reads the table.

A missing file, a missing table (migration 006 not applied) or a database
that can't be reached is not an error: that source is just left out.
"""

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Query
from pydantic import ValidationError

from app.core.config import get_settings
from app.db import connection as db
from app.schemas.runs import RunEntry, RunListResponse

logger = logging.getLogger(__name__)
router = APIRouter()

_REPO_ROOT = Path(__file__).resolve().parents[4]
DEFAULT_HISTORY_PATH = _REPO_ROOT / "automation" / "logs" / "run_history.json"
_TEXT_LIMITS = {"failure": 300, "email": 120}


def history_path() -> Path:
    configured = (get_settings().run_history_path or "").strip()
    return Path(configured) if configured else DEFAULT_HISTORY_PATH


def _entry(raw: object):
    if not isinstance(raw, dict):
        return None
    data = dict(raw)
    for key, limit in _TEXT_LIMITS.items():
        if isinstance(data.get(key), str):
            data[key] = data[key][:limit]
    try:
        return RunEntry.model_validate(data)
    except ValidationError:
        return None


def runs_from_file() -> Optional[List[RunEntry]]:
    """Entries in the history file, or None when it is missing or unreadable."""
    try:
        data = json.loads(history_path().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as exc:
        logger.warning("run history unreadable: %s", type(exc).__name__)
        return None
    raw_runs = data.get("runs") if isinstance(data, dict) else None
    return [e for e in (_entry(r) for r in raw_runs) if e is not None] if isinstance(raw_runs, list) else []


def runs_from_database(limit: int) -> Optional[List[RunEntry]]:
    """The newest entries in public.run_history, or None when it can't be read."""
    if not db.is_configured():
        return None
    try:
        rows = db.fetch_all(
            "SELECT entry FROM public.run_history ORDER BY started_at DESC LIMIT %s", (limit,)
        )
    except Exception as exc:  # no migration 006 yet, or the database is down
        logger.info("run history table not read: %s", type(exc).__name__)
        return None
    return [e for e in (_entry(row.get("entry")) for row in rows) if e is not None]


_OLDEST = datetime.min.replace(tzinfo=timezone.utc)


def _newest_first(entry: RunEntry) -> datetime:
    started = entry.started_at
    if started is None:
        return _OLDEST
    return started if started.tzinfo else started.replace(tzinfo=timezone.utc)


@router.get("/runs", response_model=RunListResponse)
def list_runs(limit: int = Query(10, ge=1, le=30)) -> RunListResponse:
    """Most recent daily runs, newest first."""
    from_file = runs_from_file()
    from_table = runs_from_database(limit)
    if from_file is None and from_table is None:
        return RunListResponse(runs=[], count=0, available=False)

    # A run can be in both places: the table adds only the ones the file lacks.
    # The sort is stable, so entries with the same start keep the file's order.
    in_file = {entry.started_at for entry in from_file or [] if entry.started_at}
    extra = [entry for entry in from_table or [] if entry.started_at not in in_file]
    runs = sorted((from_file or []) + extra, key=_newest_first, reverse=True)[:limit]
    return RunListResponse(runs=runs, count=len(runs), available=True)
