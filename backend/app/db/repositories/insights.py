"""Dashboard insights repository (read-only aggregates for the dashboard widgets).

Everything comes back from one SELECT built from sub-selects: each extra query
to the hosted database costs a network round trip, and the dashboard needs
all of it at once. Every value is a bound parameter.

Days are counted in India time (the app is India-only), so "today" matches
the user's clock. Location / company / skill rankings cover only jobs first
seen inside the requested period (the match summary too), which keeps
long-gone listings out and makes every widget describe the same jobs.
"""

from app.db import connection as db

#: India has no daylight saving, so day boundaries never shift.
TIMEZONE = "Asia/Kolkata"

_TODAY = "(NOW() AT TIME ZONE %(tz)s)::date"
_WINDOW_START = f"({_TODAY} - (%(days)s - 1))"

#: A job's place for the "top locations" list: remote jobs count as "Remote",
#: others by the first part of their location ("Hyderabad, Telangana" -> "Hyderabad").
_LOCATION = (
    "CASE WHEN j.is_remote THEN 'Remote' "
    "ELSE NULLIF(btrim(split_part(COALESCE(j.location, ''), ',', 1)), '') END"
)


def _ranked(select: str) -> str:
    """Wrap a (name, count) sub-select as a JSON array, biggest first."""
    return (
        "(SELECT COALESCE(json_agg(json_build_object('name', r.name, 'count', r.count) "
        "ORDER BY r.count DESC, r.name), '[]'::json) "
        f"FROM ({select}) r)"
    )


_RECOMMENDATIONS = _ranked(
    "SELECT recommendation AS name, COUNT(*) AS count FROM profile_matches "
    "WHERE COALESCE(recommendation, '') <> '' GROUP BY recommendation"
)

_TOP_LOCATIONS = _ranked(
    "SELECT MIN(loc) AS name, COUNT(*) AS count "
    f"FROM (SELECT {_LOCATION} AS loc FROM window_jobs j) x "
    "WHERE loc IS NOT NULL GROUP BY lower(loc) "
    "ORDER BY COUNT(*) DESC, MIN(loc) LIMIT %(limit)s"
)

_TOP_COMPANIES = _ranked(
    "SELECT c.name AS name, COUNT(*) AS count "
    "FROM window_jobs j JOIN public.companies c ON c.id = j.company_id "
    "WHERE COALESCE(btrim(c.name), '') <> '' GROUP BY c.name "
    "ORDER BY COUNT(*) DESC, c.name LIMIT %(limit)s"
)

#: Skills the AI said this profile lacks (profile_matches is already limited to the period).
_MISSING_SKILLS = _ranked(
    "SELECT MIN(skill) AS name, COUNT(*) AS count "
    "FROM (SELECT btrim(s.value) AS skill "
    "      FROM profile_matches m "
    "      CROSS JOIN LATERAL jsonb_array_elements_text("
    "          CASE WHEN jsonb_typeof(m.missing_skills) = 'array' "
    "               THEN m.missing_skills ELSE '[]'::jsonb END) AS s(value)) x "
    "WHERE skill <> '' AND length(skill) <= 40 GROUP BY lower(skill) "
    "ORDER BY COUNT(*) DESC, MIN(skill) LIMIT %(skills_limit)s"
)

_SQL = f"""
WITH window_jobs AS (
    SELECT j.id, j.company_id, j.is_remote, j.location,
           (j.first_seen_at AT TIME ZONE %(tz)s)::date AS day
    FROM public.jobs j
    WHERE j.first_seen_at >= {_WINDOW_START}::timestamp AT TIME ZONE %(tz)s
),
profile_matches AS (
    SELECT m.job_id, m.match_score, m.recommendation, m.missing_skills
    FROM public.job_matches m
    JOIN window_jobs j ON j.id = m.job_id
    WHERE m.profile_id = %(pid)s
)
SELECT
    (SELECT COALESCE(json_agg(json_build_object('date', s.day, 'count', COALESCE(c.count, 0))
                              ORDER BY s.day), '[]'::json)
       FROM (SELECT d::date AS day
               FROM generate_series({_WINDOW_START}::timestamp, {_TODAY}::timestamp,
                                    interval '1 day') AS d) s
       LEFT JOIN (SELECT day, COUNT(*) AS count FROM window_jobs GROUP BY day) c
              ON c.day = s.day) AS jobs_per_day,
    (SELECT COUNT(*) FROM public.jobs) AS total_jobs,
    (SELECT COUNT(*) FROM window_jobs) AS jobs_in_period,
    (SELECT COUNT(*) FROM public.jobs
      WHERE first_seen_at >= ({_WINDOW_START} - %(days)s)::timestamp AT TIME ZONE %(tz)s
        AND first_seen_at < {_WINDOW_START}::timestamp AT TIME ZONE %(tz)s) AS jobs_previous_period,
    (SELECT COUNT(*) FROM profile_matches) AS analyzed_jobs,
    (SELECT ROUND(AVG(match_score)) FROM profile_matches
      WHERE match_score IS NOT NULL) AS average_match,
    {_RECOMMENDATIONS} AS recommendations,
    {_TOP_LOCATIONS} AS top_locations,
    {_TOP_COMPANIES} AS top_companies,
    {_MISSING_SKILLS} AS missing_skills
"""


def dashboard_insights(profile_id: str, days: int = 30, limit: int = 6, skills_limit: int = 12) -> dict:
    """All dashboard aggregates for one profile and period ({} when the DB returns nothing)."""
    params = {
        "tz": TIMEZONE,
        "days": int(days),
        "pid": profile_id,
        "limit": int(limit),
        "skills_limit": int(skills_limit),
    }
    return db.fetch_one(_SQL, params) or {}
