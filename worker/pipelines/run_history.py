"""Short record of each daily run, read by the dashboard (GET /api/runs).

After every ``--daily`` run (live or dry, and also when it crashes) one entry
is added to ``automation/logs/run_history.json``, newest first, keeping the
last ``MAX_RUNS``. The file lives in the git-ignored logs folder and holds
counts and fixed status words only: never addresses, keys or raw errors.

Writing the history must never break a run, so every failure here is logged
and swallowed. The write is atomic (temp file + replace), so the dashboard
never reads half a file.

An API hosted elsewhere (Vercel) can't read that file, so ``save_to_database``
then copies the newest entries into public.run_history (migration 006). The
first copy brings the older entries along; ones already there are left as
they are.
"""

import json
import logging
import os
import tempfile
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger("ai-jobhunter.run-history")

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_HISTORY_PATH = os.path.join(REPO_ROOT, "automation", "logs", "run_history.json")
MAX_RUNS = 30


def history_path() -> str:
    return os.environ.get("RUN_HISTORY_PATH", "").strip() or DEFAULT_HISTORY_PATH


def _iso(value: Optional[datetime]) -> Optional[str]:
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat(timespec="seconds")


def email_summary(status: str) -> str:
    """A fixed, safe phrase for the email outcome (raw SMTP errors stay in the log)."""
    text = (status or "").strip()
    if text.startswith("sent"):
        return "sent"
    if text.startswith("send failed"):
        return "send failed"
    if text.startswith("dry run"):
        return "not sent (dry run)"
    if text.startswith("not sent (") and len(text) <= 120:
        return text  # fixed phrases such as "not sent (nothing new)"
    return "not sent" if text else ""


def entry_from_result(result, finished_at: Optional[datetime] = None) -> dict:
    """History entry for a finished run (a DailyResult)."""
    finished_at = finished_at or datetime.now(timezone.utc)
    started_at = getattr(result, "started_at", None) or finished_at
    email = email_summary(getattr(result, "email_status", ""))
    sent = email == "sent"
    persisted = getattr(result, "persisted", None) or {}
    seconds = None
    if isinstance(started_at, datetime) and started_at.tzinfo is not None:
        seconds = max(0, int((finished_at - started_at).total_seconds()))
    return {
        "started_at": _iso(started_at),
        "finished_at": _iso(finished_at),
        "seconds": seconds,
        "live": bool(getattr(result, "live", False)),
        "result": "failed" if getattr(result, "failed", False) else "ok",
        "failure": str(getattr(result, "failure", "") or "")[:300],
        "found": int(getattr(result, "discovered", 0) or 0),
        "kept": int(getattr(result, "kept", 0) or 0),
        "new_jobs": int(persisted.get("inserted", 0) or 0) if isinstance(persisted, dict) else 0,
        "email": email,
        "emailed_jobs": int(getattr(result, "digest_jobs", 0) or 0) if sent else 0,
        "emailed_news": int(getattr(result, "digest_news", 0) or 0) if sent else 0,
        "upcoming": int(getattr(result, "digest_upcoming", 0) or 0) if sent else 0,
        "follow_ups": int(getattr(result, "digest_follow_ups", 0) or 0) if sent else 0,
    }


def crash_entry(exc: BaseException, started_at: datetime, live: bool,
                finished_at: Optional[datetime] = None) -> dict:
    """History entry for a run that stopped with an exception (type name only)."""
    finished_at = finished_at or datetime.now(timezone.utc)
    return {
        "started_at": _iso(started_at),
        "finished_at": _iso(finished_at),
        "seconds": max(0, int((finished_at - started_at).total_seconds())),
        "live": bool(live),
        "result": "crashed",
        "failure": f"the run stopped with an error ({type(exc).__name__}); see the log file",
        "found": 0, "kept": 0, "new_jobs": 0, "email": "not sent",
        "emailed_jobs": 0, "emailed_news": 0, "upcoming": 0, "follow_ups": 0,
    }


def load_runs(path: Optional[str] = None) -> list:
    """Entries newest first; [] when the file is missing or unreadable."""
    path = path or history_path()
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except FileNotFoundError:
        return []
    except (OSError, ValueError) as exc:
        logger.warning("run history unreadable (%s); starting a new one", type(exc).__name__)
        return []
    runs = data.get("runs") if isinstance(data, dict) else None
    return [run for run in runs if isinstance(run, dict)] if isinstance(runs, list) else []


def record_run(entry: dict, path: Optional[str] = None) -> bool:
    """Add ``entry`` to the history file. Returns False (and logs) on any failure."""
    path = path or history_path()
    try:
        runs = [entry] + load_runs(path)
        folder = os.path.dirname(path) or "."
        os.makedirs(folder, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".run_history.", suffix=".tmp", dir=folder)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump({"version": 1, "runs": runs[:MAX_RUNS]}, handle, indent=1)
            os.replace(tmp, path)
        except BaseException:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise
        return True
    except Exception as exc:
        logger.warning("run history not saved: %s", type(exc).__name__)
        return False


_INSERT_RUN = (
    "INSERT INTO public.run_history (started_at, finished_at, entry) "
    "VALUES (%s, %s, %s::jsonb) ON CONFLICT (started_at) DO NOTHING"
)


def save_to_database(runs: Optional[list] = None) -> bool:
    """Copy the newest ``MAX_RUNS`` entries into public.run_history.

    Returns False (and logs) when the database isn't set up or reachable, or
    migration 006 hasn't been applied; never raises.
    """
    try:
        from worker.db import client as db

        if not db.is_configured():
            return False
        runs = load_runs() if runs is None else runs
        rows = [run for run in runs[:MAX_RUNS] if isinstance(run, dict) and run.get("started_at")]
        if not rows:
            return False
        with db.transaction() as cur:
            for run in rows:
                cur.execute(_INSERT_RUN, (run["started_at"], run.get("finished_at"), json.dumps(run)))
        return True
    except Exception as exc:
        if type(exc).__name__ == "UndefinedTable":
            logger.info("run history kept in the file only: apply migration 006 to copy it to the database")
        else:
            logger.warning("run history not copied to the database: %s", type(exc).__name__)
        return False
