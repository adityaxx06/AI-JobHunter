"""Digest reads + "already emailed" bookkeeping (notifications table).

A job is emailed once per profile: after a successful send, one
``notifications`` row (type ``job_alert``) is written per job, and the
candidate query excludes jobs that already have one. Parameterized SQL only.
"""

from worker.db import client as db

JOB_ALERT = "job_alert"


def load_digest_candidates(profile_id: str, lookback_days: int, limit: int = 400) -> list:
    """Recently discovered active jobs not yet emailed, with stored AI scores."""
    rows = db.fetch_all(
        """SELECT j.id AS job_id, j.title, j.description, j.location, j.is_remote,
                  j.employment_type, j.experience_level, j.skills, j.apply_url,
                  j.posted_at, j.first_seen_at, j.salary_min, j.salary_max,
                  j.salary_currency, j.salary_period, c.name AS company_name,
                  m.match_score, m.trust_score, m.recommendation, m.reason,
                  m.strengths, m.missing_skills,
                  (SELECT array_agg(DISTINCT s.source_name)
                     FROM public.job_sources s WHERE s.job_id = j.id) AS source_names,
                  (SELECT array_agg(DISTINCT s.source_type)
                     FROM public.job_sources s WHERE s.job_id = j.id) AS source_types,
                  (SELECT string_agg(DISTINCT s.metadata->>'via', ', ')
                     FROM public.job_sources s WHERE s.job_id = j.id) AS via
           FROM public.jobs j
           LEFT JOIN public.companies c ON c.id = j.company_id
           LEFT JOIN public.job_matches m ON m.job_id = j.id AND m.profile_id = %s
           WHERE j.status = 'active'
             AND j.first_seen_at >= NOW() - make_interval(days => %s)
             AND NOT EXISTS (
                 SELECT 1 FROM public.notifications n
                 WHERE n.profile_id = %s AND n.job_id = j.id AND n.type = %s)
           ORDER BY j.first_seen_at DESC
           LIMIT %s""",
        (profile_id, int(lookback_days), profile_id, JOB_ALERT, int(limit)),
    )
    return [dict(row) for row in rows or []]


def record_job_alerts(profile_id: str, jobs: list, channel: str = "email") -> int:
    """One sent ``job_alert`` row per emailed job (single transaction)."""
    written = 0
    with db.transaction() as tx:
        for job in jobs:
            job_id = getattr(job, "job_id", None)
            if not job_id:
                continue
            tx.execute(
                """INSERT INTO public.notifications
                   (profile_id, type, channel, title, message, job_id, sent_at, status)
                   VALUES (%s, %s, %s, %s, %s, %s, NOW(), 'sent')""",
                (profile_id, JOB_ALERT, channel, (job.title or "")[:300],
                 (job.apply_url or "")[:1000], job_id),
            )
            written += 1
    return written


# -- tracker reminders (read-only) ---------------------------------------------------

def has_next_step_column() -> bool:
    """True once migration 003 added applications.next_step_at."""
    row = db.fetch_one(
        """SELECT 1 AS ok FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'applications'
             AND column_name = 'next_step_at'""")
    return bool(row)


def load_follow_ups(profile_id: str, min_days: int = 7, limit: int = 5) -> list:
    """Applications still at 'applied' with no change for ``min_days`` days, oldest first."""
    rows = db.fetch_all(
        """SELECT a.job_id, j.title, c.name AS company_name, j.apply_url,
                  COALESCE(a.applied_at, a.created_at) AS applied_at
           FROM public.applications a
           JOIN public.jobs j ON j.id = a.job_id
           LEFT JOIN public.companies c ON c.id = j.company_id
           WHERE a.profile_id = %s AND a.status = 'applied'
             AND COALESCE(a.applied_at, a.created_at) <= NOW() - make_interval(days => %s)
             AND a.updated_at <= NOW() - make_interval(days => %s)
           ORDER BY COALESCE(a.applied_at, a.created_at) ASC
           LIMIT %s""",
        (profile_id, int(min_days), int(min_days), int(limit)),
    )
    return [dict(row) for row in rows or []]


def load_upcoming_steps(profile_id: str, within_days: int = 3, limit: int = 5) -> list:
    """Interviews / tests scheduled from now to ``within_days`` ahead (needs migration 003)."""
    rows = db.fetch_all(
        """SELECT a.job_id, j.title, c.name AS company_name, a.status, a.next_step_at
           FROM public.applications a
           JOIN public.jobs j ON j.id = a.job_id
           LEFT JOIN public.companies c ON c.id = j.company_id
           WHERE a.profile_id = %s
             AND a.next_step_at >= NOW()
             AND a.next_step_at < NOW() + make_interval(days => %s)
           ORDER BY a.next_step_at ASC
           LIMIT %s""",
        (profile_id, int(within_days), int(limit)),
    )
    return [dict(row) for row in rows or []]
