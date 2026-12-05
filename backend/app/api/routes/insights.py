"""Dashboard insights endpoint (read-only).

``GET /api/insights/{profile_id}?days=30`` feeds the dashboard widgets in one
response: new jobs per day (India time, zero-filled), the period's total vs
the period before, and, for jobs found in the period, the profile's match
summary and the most common locations, companies and missing skills.
No writes, no AI calls.
"""

import json
from uuid import UUID

from fastapi import APIRouter, Query

from app.api.deps import db_unavailable
from app.db.repositories import insights as repo
from app.schemas.insights import DayCount, InsightsResponse, NamedCount

router = APIRouter()


def _list(value: object) -> list:
    """JSON array from the DB (psycopg decodes json; tolerate a raw string)."""
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return []
    return value if isinstance(value, list) else []


def _int(value: object) -> int:
    try:
        return int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0


def _named(value: object) -> list[NamedCount]:
    return [
        NamedCount(name=str(entry["name"]), count=_int(entry.get("count")))
        for entry in _list(value)
        if isinstance(entry, dict) and str(entry.get("name") or "").strip()
    ]


@router.get("/insights/{profile_id}", response_model=InsightsResponse)
def get_insights(profile_id: UUID, days: int = Query(30, ge=7, le=90)) -> InsightsResponse:
    """Aggregates for the dashboard widgets over the last ``days`` days."""
    try:
        row = repo.dashboard_insights(str(profile_id), days)
    except Exception as exc:
        raise db_unavailable(exc)
    average = row.get("average_match")
    return InsightsResponse(
        profile_id=profile_id,
        days=days,
        timezone=repo.TIMEZONE,
        jobs_per_day=[
            DayCount(date=entry["date"], count=_int(entry.get("count")))
            for entry in _list(row.get("jobs_per_day"))
            if isinstance(entry, dict) and entry.get("date")
        ],
        total_jobs=_int(row.get("total_jobs")),
        jobs_in_period=_int(row.get("jobs_in_period")),
        jobs_previous_period=_int(row.get("jobs_previous_period")),
        analyzed_jobs=_int(row.get("analyzed_jobs")),
        average_match=None if average is None else _int(average),
        recommendations=_named(row.get("recommendations")),
        top_locations=_named(row.get("top_locations")),
        top_companies=_named(row.get("top_companies")),
        missing_skills=_named(row.get("missing_skills")),
    )
