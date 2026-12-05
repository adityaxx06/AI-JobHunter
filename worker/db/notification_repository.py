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
