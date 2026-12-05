"""Google Jobs (via SerpApi) configuration — env-driven, key server-side only.

Google's job search aggregates postings from LinkedIn, Naukri, Indeed,
Internshala, Glassdoor, company career sites and more. SerpApi exposes it
as a documented JSON API (``engine=google_jobs``, https://serpapi.com/google-jobs-api).
This is how LinkedIn/Indeed/Internshala listings reach the app without
scraping those sites.

Budget: the free plan is 250 searches/month and each successful, uncached
search costs one. Default 3 queries/run x 2 runs/day ≈ 186/month. Queries
rotate across runs (see worker/utils/rotation.py), so a long query list is
covered over a few days instead of spending more per run.

``SERPAPI_API_KEY`` is a secret: never logged, never sent to the frontend.
"""

import os

DEFAULT_TIMEOUT_SECONDS = 25.0
DEFAULT_QUERIES_PER_RUN = 3
MAX_QUERIES_PER_RUN = 10
DEFAULT_LOCATION = "India"

#: Remote-first defaults for an Indian fresher in software/AI. Override with
#: GOOGLE_JOBS_QUERIES (";"-separated). Google applies the location below.
DEFAULT_QUERIES = [
    "remote software developer intern",
    "python developer fresher",
    "AI ML intern",
    "remote full stack developer fresher",
    "generative AI intern",
    "react developer intern work from home",
    "software engineer fresher",
    "backend developer intern",
    "remote machine learning engineer fresher",
]


def _get(env: object, key: str, default: str = "") -> str:
    if env is None:
        return os.environ.get(key, default)
    get = env.get if hasattr(env, "get") else (lambda k, d="": os.environ.get(k, d))
    return get(key, default)


def _parse_bool(value: object) -> bool:
    return str(value or "").strip().lower() in ("1", "true", "yes", "on")


def _split(raw: str) -> list:
    values, seen = [], set()
    for chunk in (raw or "").split(";"):
        token = chunk.strip()
        if token and token.lower() not in seen:
            seen.add(token.lower())
            values.append(token)
    return values


def is_enabled(env: object = None) -> bool:
    """True only when GOOGLE_JOBS_ENABLED is explicitly truthy (default off)."""
    return _parse_bool(_get(env, "GOOGLE_JOBS_ENABLED", ""))


def get_api_key(env: object = None) -> str:
    """SerpApi key ("" when missing). Never log the return value."""
    return (_get(env, "SERPAPI_API_KEY", "") or "").strip()


def get_queries(env: object = None) -> list:
    """Configured queries (``;``-separated) or the remote-first defaults."""
    configured = _split(_get(env, "GOOGLE_JOBS_QUERIES", ""))
    return configured or list(DEFAULT_QUERIES)


def get_location(env: object = None) -> str:
    """Google location string (default ``India``)."""
    return (_get(env, "GOOGLE_JOBS_LOCATION", DEFAULT_LOCATION) or "").strip() or DEFAULT_LOCATION


def get_queries_per_run(env: object = None) -> int:
    """Searches spent per run (default 3, clamped 1..10)."""
    try:
        value = int(str(_get(env, "GOOGLE_JOBS_QUERIES_PER_RUN", DEFAULT_QUERIES_PER_RUN)))
    except (TypeError, ValueError):
        value = DEFAULT_QUERIES_PER_RUN
    return max(1, min(MAX_QUERIES_PER_RUN, value))


def get_timeout(env: object = None) -> float:
    """Per-request seconds (default 25, clamped 5..120)."""
    try:
        value = float(str(_get(env, "GOOGLE_JOBS_TIMEOUT", DEFAULT_TIMEOUT_SECONDS)))
    except (TypeError, ValueError):
        value = DEFAULT_TIMEOUT_SECONDS
    return max(5.0, min(120.0, value))
