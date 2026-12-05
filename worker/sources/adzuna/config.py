"""Adzuna job search API configuration — env-driven, keys server-side only.

Official API (https://developer.adzuna.com): free key on signup, intended
for evaluation and personal job search. Terms: displayed listings must be
labelled "Adzuna" with a link to the local Adzuna site — the email digest
adds that credit whenever Adzuna jobs are included.

``ADZUNA_APP_ID`` / ``ADZUNA_APP_KEY`` are credentials: never logged.
``ADZUNA_COUNTRY`` defaults to ``in`` (India). Verify it once with a live
dry run after adding the keys; the docs' country list is rendered by
JavaScript and could not be confirmed offline.
"""

import os

DEFAULT_TIMEOUT_SECONDS = 20.0
DEFAULT_COUNTRY = "in"
DEFAULT_MAX_DAYS_OLD = 3
DEFAULT_RESULTS_PER_PAGE = 50
MAX_KEYWORDS = 5

DEFAULT_KEYWORDS = [
    "software developer intern",
    "python developer fresher",
    "machine learning intern",
    "full stack developer fresher",
    "remote developer intern",
]

#: Local site used for the required attribution link.
COUNTRY_SITES = {"in": "https://www.adzuna.in", "gb": "https://www.adzuna.co.uk",
                 "us": "https://www.adzuna.com"}
COUNTRY_CURRENCY = {"in": "INR", "gb": "GBP", "us": "USD"}


def _get(env: object, key: str, default: str = "") -> str:
    if env is None:
        return os.environ.get(key, default)
    get = env.get if hasattr(env, "get") else (lambda k, d="": os.environ.get(k, d))
    return get(key, default)


def _int(env: object, key: str, default: int, low: int, high: int) -> int:
    try:
        value = int(str(_get(env, key, default)))
    except (TypeError, ValueError):
        value = default
    return max(low, min(high, value))


def is_enabled(env: object = None) -> bool:
    return str(_get(env, "ADZUNA_ENABLED", "") or "").strip().lower() in ("1", "true", "yes", "on")


def get_credentials(env: object = None) -> tuple:
    """(app_id, app_key) — never log these."""
    return ((_get(env, "ADZUNA_APP_ID", "") or "").strip(),
            (_get(env, "ADZUNA_APP_KEY", "") or "").strip())


def get_country(env: object = None) -> str:
    value = (_get(env, "ADZUNA_COUNTRY", DEFAULT_COUNTRY) or "").strip().lower()
    return value if value.isalpha() and len(value) == 2 else DEFAULT_COUNTRY


def get_keywords(env: object = None) -> list:
    raw = _get(env, "ADZUNA_KEYWORDS", "") or ""
    values, seen = [], set()
    for chunk in raw.split(";"):
        token = chunk.strip()
        if token and token.lower() not in seen:
            seen.add(token.lower())
            values.append(token)
    return (values or list(DEFAULT_KEYWORDS))[:MAX_KEYWORDS]


def get_where(env: object = None) -> str:
    """Optional location filter (e.g. ``Bangalore``); empty = whole country."""
    return (_get(env, "ADZUNA_WHERE", "") or "").strip()


def get_max_days_old(env: object = None) -> int:
    return _int(env, "ADZUNA_MAX_DAYS_OLD", DEFAULT_MAX_DAYS_OLD, 1, 30)


def get_results_per_page(env: object = None) -> int:
    return _int(env, "ADZUNA_RESULTS_PER_PAGE", DEFAULT_RESULTS_PER_PAGE, 1, 50)


def get_timeout(env: object = None) -> float:
    try:
        value = float(str(_get(env, "ADZUNA_TIMEOUT", DEFAULT_TIMEOUT_SECONDS)))
    except (TypeError, ValueError):
        value = DEFAULT_TIMEOUT_SECONDS
    return max(5.0, min(120.0, value))


def attribution_url(country: str = "") -> str:
    return COUNTRY_SITES.get((country or get_country()).lower(), "https://www.adzuna.com")
