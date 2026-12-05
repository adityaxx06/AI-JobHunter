"""Saved-jobs endpoints (Phase 5.5B, additive).

Minimal REST over the existing ``saved_jobs`` table: list saved IDs (Save
button state), list saved jobs with details (Saved page, read-only), save
(idempotent), unsave. UUID path params yield 422 when malformed; unknown
saves yield 404 on delete.
"""

from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import db_unavailable
from app.db.repositories import saved as repo
from app.schemas.jobs import SavedJobIdsResponse, SavedJobItem, SavedJobListResponse, SavedJobResponse

router = APIRouter()


@router.get("/saved-jobs/{profile_id}", response_model=SavedJobIdsResponse)
def list_saved(profile_id: UUID) -> SavedJobIdsResponse:
    """Job IDs saved by a profile (for Save-button initial state)."""
    try:
        ids = repo.list_saved_job_ids(str(profile_id))
    except Exception as exc:
        raise db_unavailable(exc)
    return SavedJobIdsResponse(profile_id=profile_id, job_ids=ids)


def _string_list(value) -> list[str]:
    return [str(item) for item in value if str(item).strip()] if isinstance(value, list) else []


@router.get("/saved-jobs/{profile_id}/jobs", response_model=SavedJobListResponse)
def list_saved_jobs(profile_id: UUID, limit: int = Query(100, ge=1, le=200)) -> SavedJobListResponse:
    """Saved jobs with details and this profile's AI match, newest save first."""
    try:
        rows = repo.list_saved_jobs(str(profile_id), limit)
    except Exception as exc:
        raise db_unavailable(exc)
    items = [
        SavedJobItem(
            id=row["id"], title=row.get("title") or "",
            company=row.get("company_name"), location=row.get("location"),
            is_remote=row.get("is_remote"), employment_type=row.get("employment_type"),
            apply_url=row.get("apply_url"), source=row.get("source_type"),
            salary_min=row.get("salary_min"), salary_max=row.get("salary_max"),
            salary_currency=row.get("salary_currency"),
            match_score=row.get("match_score"), trust_score=row.get("trust_score"),
            recommendation=row.get("recommendation"),
            strengths=_string_list(row.get("strengths")),
            missing_skills=_string_list(row.get("missing_skills")),
            reason=row.get("reason"), posted_at=row.get("posted_at"),
            created_at=row.get("created_at"), updated_at=row.get("updated_at"),
            saved_at=row.get("saved_at"),
        )
        for row in rows
    ]
    count = int(rows[0].get("total_count") or len(rows)) if rows else 0
    return SavedJobListResponse(profile_id=profile_id, items=items, count=count)


@router.post("/saved-jobs/{profile_id}/{job_id}", response_model=SavedJobResponse,
             status_code=status.HTTP_201_CREATED)
def save(profile_id: UUID, job_id: UUID) -> SavedJobResponse:
    """Save a job (re-saving the same job stays saved — no duplicates)."""
    try:
        row = repo.save_job(str(profile_id), str(job_id))
    except Exception as exc:
        raise db_unavailable(exc)
    if row is None:
        # ON CONFLICT DO NOTHING returned nothing: already saved.
        return SavedJobResponse(profile_id=profile_id, job_id=job_id, saved=True)
    return SavedJobResponse(profile_id=profile_id, job_id=job_id, saved=True)


@router.delete("/saved-jobs/{profile_id}/{job_id}", response_model=SavedJobResponse)
def unsave(profile_id: UUID, job_id: UUID) -> SavedJobResponse:
    """Remove a save (404 when the job was never saved)."""
    try:
        row = repo.unsave_job(str(profile_id), str(job_id))
    except Exception as exc:
        raise db_unavailable(exc)
    if row is None:
        raise HTTPException(status_code=404, detail="job not saved")
    return SavedJobResponse(profile_id=profile_id, job_id=job_id, saved=False)
