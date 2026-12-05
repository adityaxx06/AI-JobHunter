"""Saved-jobs repository (Phase 5.5B, additive).

Thin parameterized access over the existing ``saved_jobs`` table
(UNIQUE(profile_id, job_id) — re-saving is a no-op, never a duplicate).
No schema change; follows the existing repository conventions.
"""

from typing import Optional

from app.db import connection as db


def list_saved_job_ids(profile_id: str) -> list[str]:
    """Job IDs the profile saved, newest first."""
    rows = db.fetch_all(
        """SELECT job_id FROM public.saved_jobs
           WHERE profile_id = %s
           ORDER BY created_at DESC""",
        (profile_id,),
    )
    return [str(row["job_id"]) for row in (rows or []) if row.get("job_id")]


def save_job(profile_id: str, job_id: str) -> Optional[dict]:
    """Save a job (idempotent — existing save is returned unchanged)."""
    return db.execute(
        """INSERT INTO public.saved_jobs (profile_id, job_id)
           VALUES (%s, %s)
           ON CONFLICT (profile_id, job_id) DO NOTHING
           RETURNING id, profile_id, job_id, created_at""",
        (profile_id, job_id),
    )


def unsave_job(profile_id: str, job_id: str) -> Optional[dict]:
    """Remove a save (None when there was nothing saved)."""
    return db.execute(
        """DELETE FROM public.saved_jobs
           WHERE profile_id = %s AND job_id = %s
           RETURNING id""",
        (profile_id, job_id),
    )


def list_saved_jobs(profile_id: str, limit: int = 100) -> list[dict]:
    """Saved jobs with their details and this profile's AI match, newest save first.

    Read-only. ``total_count`` (window count) carries the number of saved
    jobs even when ``limit`` cuts the list short. ``job_matches`` is unique
    per (profile, job), so the LEFT JOIN never duplicates a row.
    """
    safe_limit = max(1, min(int(limit), 200))
    return db.fetch_all(
        """SELECT j.id, j.title, j.location, j.is_remote, j.employment_type,
                  j.apply_url, j.posted_at, j.created_at, j.updated_at,
                  j.salary_min, j.salary_max, j.salary_currency,
                  c.name AS company_name,
                  m.match_score, m.trust_score, m.recommendation,
                  m.strengths, m.missing_skills, m.reason,
                  (SELECT src.source_type FROM public.job_sources src
                    WHERE src.job_id = j.id
                    ORDER BY src.discovered_at ASC
                    LIMIT 1) AS source_type,
                  s.created_at AS saved_at,
                  COUNT(*) OVER () AS total_count
           FROM public.saved_jobs s
           JOIN public.jobs j ON j.id = s.job_id
           LEFT JOIN public.companies c ON c.id = j.company_id
           LEFT JOIN public.job_matches m ON m.job_id = j.id AND m.profile_id = s.profile_id
           WHERE s.profile_id = %s
           ORDER BY s.created_at DESC
           LIMIT %s""",
        (profile_id, safe_limit),
    ) or []
