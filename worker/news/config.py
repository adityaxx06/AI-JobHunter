"""Hiring-news configuration (env-driven, no secrets here).

Uses the existing Tavily key with ``topic=news``. Budget: 3 queries/run x
2 runs/day ≈ 186 credits/month, on top of job discovery — within Tavily's
≈1,000 free credits/month. Queries rotate across runs so every company is
covered every few days.
"""

import os

DEFAULT_COMPANIES = [
    "TCS", "Infosys", "Wipro", "HCLTech", "Tech Mahindra", "Accenture",
    "Cognizant", "Capgemini", "IBM", "Google", "Microsoft", "Amazon",
    "Deloitte", "Zoho", "Flipkart",
]

#: Company-agnostic searches (announcements from any company/portal).
GENERIC_QUERIES = [
    "internship program applications open India students",
    "off campus drive freshers software engineers India",
    "fresher hiring drive IT companies India",
    "remote internship program applications open students",
    "graduate engineer trainee hiring freshers India",
]

#: Social networks and messaging apps: reposts and paid-'internship' ads, not
#: announcements. ``NEWS_BLOCKED_DOMAINS`` adds more (subdomains included).
DEFAULT_BLOCKED_DOMAINS = (
    "facebook.com", "instagram.com", "twitter.com", "x.com", "threads.net",
    "youtube.com", "tiktok.com", "pinterest.com", "quora.com", "reddit.com", "t.me",
    "telegram.me", "whatsapp.com", "sharechat.com",
)

DEFAULT_QUERIES_PER_RUN = 3
DEFAULT_MAX_ITEMS = 8
DEFAULT_AI_MAX_ITEMS = 8
DEFAULT_TIME_RANGE = "week"
DEFAULT_LOOKBACK_DAYS = 7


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


def _split(raw: str) -> list:
    values, seen = [], set()
    for chunk in (raw or "").split(";"):
        token = chunk.strip()
        if token and token.lower() not in seen:
            seen.add(token.lower())
            values.append(token)
    return values


def is_enabled(env: object = None) -> bool:
    return str(_get(env, "NEWS_ENABLED", "") or "").strip().lower() in ("1", "true", "yes", "on")


def get_companies(env: object = None) -> list:
    return _split(_get(env, "NEWS_COMPANIES", "")) or list(DEFAULT_COMPANIES)


def get_extra_queries(env: object = None) -> list:
    """Additional free-text queries (``NEWS_EXTRA_QUERIES``, ``;``-separated)."""
    return _split(_get(env, "NEWS_EXTRA_QUERIES", ""))


def get_queries_per_run(env: object = None) -> int:
    return _int(env, "NEWS_QUERIES_PER_RUN", DEFAULT_QUERIES_PER_RUN, 1, 8)


def get_max_items(env: object = None) -> int:
    """News items per email (default 8)."""
    return _int(env, "NEWS_MAX_ITEMS", DEFAULT_MAX_ITEMS, 1, 30)


def get_ai_max_items(env: object = None) -> int:
    """Gemini summaries per run (default 8; only new items, only when AI is on)."""
    return _int(env, "NEWS_AI_MAX_ITEMS", DEFAULT_AI_MAX_ITEMS, 0, 30)


def get_time_range(env: object = None) -> str:
    value = (_get(env, "NEWS_TIME_RANGE", DEFAULT_TIME_RANGE) or "").strip().lower()
    return value if value in ("day", "week", "month") else DEFAULT_TIME_RANGE


def get_lookback_days(env: object = None) -> int:
    return _int(env, "NEWS_LOOKBACK_DAYS", DEFAULT_LOOKBACK_DAYS, 1, 30)


def get_blocked_domains(env: object = None) -> tuple:
    """Defaults plus ``NEWS_BLOCKED_DOMAINS`` (``;`` or ``,`` separated)."""
    extra = (_get(env, "NEWS_BLOCKED_DOMAINS", "") or "").replace(",", ";")
    domains = list(DEFAULT_BLOCKED_DOMAINS)
    for token in _split(extra):
        token = token.lower().removeprefix("www.")
        if token not in domains:
            domains.append(token)
    return tuple(domains)
