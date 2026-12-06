"""AI-JobHunter backend entrypoint (FastAPI).

Dashboard API over Supabase PostgreSQL: jobs, matches, deterministic ranking
(worker pipeline, zero AI calls), applications, profile, news, run status,
plus the apply kit and resume upload (one Gemini call each, on request).
The app starts with DATABASE_URL unset; DB endpoints then report
"not_configured" instead of failing at import.

Login: with AUTH_ENABLED=true every router below except the health checks
requires a Supabase access token (app/core/auth.py). Off by default.
"""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    applications,
    apply_kit,
    db,
    insights,
    jobs,
    matches,
    me,
    news,
    profile,
    rankings,
    runs,
    saved,
)
from app.core.auth import require_user
from app.core.config import get_settings

settings = get_settings()


def docs_settings(enabled: bool) -> dict:
    """Where the interactive API docs live; nowhere when API_DOCS=false (hosted)."""
    if enabled:
        return {"docs_url": "/docs", "redoc_url": "/redoc", "openapi_url": "/openapi.json"}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


def allowed_origins(frontend_url: str) -> list:
    """FRONTEND_URL as a list. Browsers send the origin without a trailing slash."""
    return [origin.strip().rstrip("/") for origin in frontend_url.split(",") if origin.strip()]


app = FastAPI(title="AI-JobHunter API", version="0.3.0", **docs_settings(settings.api_docs))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(settings.frontend_url),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)

# Health checks stay open (no personal data); everything else needs a login
# once AUTH_ENABLED is on.
app.include_router(db.router, prefix="/api", tags=["system"])

signed_in = [Depends(require_user)]
app.include_router(me.router, prefix="/api", tags=["account"], dependencies=signed_in)
app.include_router(profile.router, prefix="/api", tags=["profiles"], dependencies=signed_in)
app.include_router(jobs.router, prefix="/api", tags=["jobs"], dependencies=signed_in)
app.include_router(matches.router, prefix="/api", tags=["matches"], dependencies=signed_in)
app.include_router(rankings.router, prefix="/api", tags=["rankings"], dependencies=signed_in)
app.include_router(applications.router, prefix="/api", tags=["applications"], dependencies=signed_in)
app.include_router(apply_kit.router, prefix="/api", tags=["apply-kit"], dependencies=signed_in)
app.include_router(saved.router, prefix="/api", tags=["saved"], dependencies=signed_in)
app.include_router(news.router, prefix="/api", tags=["news"], dependencies=signed_in)
app.include_router(insights.router, prefix="/api", tags=["insights"], dependencies=signed_in)
app.include_router(runs.router, prefix="/api", tags=["system"], dependencies=signed_in)


@app.get("/api/health")
def health() -> dict:
    """Health check (unchanged since Phase 1)."""
    return {"status": "ok", "service": "AI-JobHunter API"}
