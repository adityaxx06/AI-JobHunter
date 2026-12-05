"""Daily-run status: ``GET /api/runs`` (read-only, no database).

The worker writes ``automation/logs/run_history.json`` after every daily run.
Reading that local file instead of the database means the dashboard can still
say "the last run failed: database unreachable" while the database is down.
A missing or broken file is not an error: the list is just empty.
"""

import json
import logging
from pathlib import Path

from fastapi import APIRouter, Query
from pydantic import ValidationError

from app.core.config import get_settings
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


@router.get("/runs", response_model=RunListResponse)
def list_runs(limit: int = Query(10, ge=1, le=30)) -> RunListResponse:
    """Most recent daily runs, newest first."""
    try:
        data = json.loads(history_path().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return RunListResponse(runs=[], count=0, available=False)
    except (OSError, ValueError) as exc:
        logger.warning("run history unreadable: %s", type(exc).__name__)
        return RunListResponse(runs=[], count=0, available=False)
    raw_runs = data.get("runs") if isinstance(data, dict) else None
    entries = [e for e in (_entry(r) for r in raw_runs) if e is not None] if isinstance(raw_runs, list) else []
    runs = entries[:limit]
    return RunListResponse(runs=runs, count=len(runs), available=True)
