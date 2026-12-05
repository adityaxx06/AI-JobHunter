"""Apply kit: ``POST /api/apply-kit/{profile_id}/{job_id}``.

Makes one Gemini call to prepare tailored application help for one job (why
you fit, skills to put first, gaps, resume points, a cover note and likely
interview questions). Nothing is stored; the dashboard keeps the result in
the browser. Errors carry ``{"code", "message"}`` so the page can say why.
"""

from uuid import UUID

from fastapi import APIRouter, HTTPException

from app.api.deps import db_unavailable
from app.schemas.apply_kit import ApplyKitResponse
from app.services import apply_kit_service as service

router = APIRouter()


@router.post("/apply-kit/{profile_id}/{job_id}", response_model=ApplyKitResponse)
def create_apply_kit(profile_id: UUID, job_id: UUID) -> ApplyKitResponse:
    try:
        result = service.generate_apply_kit(str(profile_id), str(job_id))
    except service.ApplyKitError as exc:
        raise HTTPException(status_code=exc.status, detail={"code": exc.code, "message": exc.message})
    except Exception as exc:
        raise db_unavailable(exc)
    return ApplyKitResponse(**result)
