"""Adzuna payload -> DiscoveredJob (pure functions, nothing fabricated).

Documented result fields used: ``id``, ``title``, ``description``
(a snippet), ``created`` (ISO-8601), ``redirect_url``,
``company.display_name``, ``location.display_name``, ``location.area[]``,
``salary_min``/``salary_max``, ``salary_is_predicted``, ``contract_time``,
``contract_type``, ``category.label``.

- Titles/descriptions may carry highlight markup; the shared stdlib
  html-to-text helper cleans them.
- Predicted salaries (``salary_is_predicted`` truthy) are Adzuna estimates,
  not employer data, so they are dropped.
- When ``location.area`` starts with the country ("India") but the display
  name does not mention it, ", India" is appended so the geography gate can
  verify the job instead of marking it unverified.
"""

from datetime import timezone
from urllib.parse import urlsplit

from worker.models.job import DiscoveredJob
from worker.processors.ranking.eligibility import parse_posted_at
from worker.sources.adzuna import config as adzuna_config
from worker.sources.html_text import html_to_text

SOURCE_TYPE = "job_board"
SOURCE_NAME = "adzuna"
_REMOTE_HINTS = ("remote", "work from home", "work-from-home", "wfh")


def _text(value: object) -> str:
    return value.strip() if isinstance(value, str) and value.strip() else ""


def _clean(value: object) -> str:
    text = _text(value)
    return html_to_text(text) if "<" in text or "&" in text else text


def _http_url(value: object) -> str:
    text = _text(value)
    try:
        parts = urlsplit(text)
    except Exception:
        return ""
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        return ""
    return text


def _display(value: object) -> str:
    return _text(value.get("display_name")) if isinstance(value, dict) else ""


def _location(item: dict) -> str:
    loc = item.get("location") if isinstance(item.get("location"), dict) else {}
    display = _text(loc.get("display_name"))
    area = loc.get("area") if isinstance(loc.get("area"), list) else []
    country = _text(area[0]) if area else ""
    if country and country.lower() not in display.lower():
        return f"{display}, {country}" if display else country
    return display


def _salary(value: object, predicted: bool):
    if predicted or isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return int(value) if value > 0 else None


def _predicted(item: dict) -> bool:
    flag = item.get("salary_is_predicted")
    return str(flag).strip() in ("1", "true", "True")


def parse_job(item: dict, country: str = "") -> DiscoveredJob:
    """Map one ``results`` item (raises ValueError when unusable)."""
    if not isinstance(item, dict):
        raise ValueError("job item must be an object")
    title = _clean(item.get("title"))
    if not title:
        raise ValueError("job item has no title")
    url = _http_url(item.get("redirect_url"))
    if not url:
        raise ValueError("job item has no usable link")
    description = _clean(item.get("description"))
    location = _location(item)
    haystack = f"{title} {location} {description}".lower()
    remote = any(hint in haystack for hint in _REMOTE_HINTS)
    predicted = _predicted(item)
    posted = parse_posted_at(item.get("created"))
    if posted is not None and posted.tzinfo is None:
        posted = posted.replace(tzinfo=timezone.utc)
    country = (country or adzuna_config.get_country()).lower()
    category = item.get("category") if isinstance(item.get("category"), dict) else {}
    raw = dict(item)
    raw["via"] = "Adzuna"
    raw["category_label"] = _text(category.get("label"))
    return DiscoveredJob(
        external_id=str(item.get("id") or "")[:200],
        title=title,
        company_name=_display(item.get("company")),
        location=location,
        is_remote=remote,
        employment_type=_text(item.get("contract_time")).replace("_", "-"),
        description=description,
        salary_min=_salary(item.get("salary_min"), predicted),
        salary_max=_salary(item.get("salary_max"), predicted),
        salary_currency=adzuna_config.COUNTRY_CURRENCY.get(country, "INR"),
        source_type=SOURCE_TYPE,
        source_name=SOURCE_NAME,
        source_url=url,
        apply_url=url,
        posted_at=posted,
        raw_data=raw,
    )


def parse_search_jobs(payload: dict, country: str = "") -> list:
    """Map ``results`` (skips unusable items, never raises)."""
    if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
        return []
    parsed = []
    for item in payload["results"]:
        try:
            parsed.append(parse_job(item, country))
        except (ValueError, AttributeError, TypeError):
            continue
    return parsed
