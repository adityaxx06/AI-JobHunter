"""Daily-run history for the dashboard's run status (read from a local file)."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel


class RunEntry(BaseModel):
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    seconds: Optional[int] = None
    live: bool = False
    result: Literal["ok", "failed", "crashed"]
    failure: str = ""
    found: int = 0
    kept: int = 0
    new_jobs: int = 0
    email: str = ""
    emailed_jobs: int = 0
    emailed_news: int = 0
    upcoming: int = 0
    follow_ups: int = 0


class RunListResponse(BaseModel):
    runs: List[RunEntry]
    count: int
    # False until the first run writes the history file (or when it is unreadable).
    available: bool
