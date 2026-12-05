"""Google Jobs payload -> DiscoveredJob (pure functions, nothing fabricated).

Documented item fields used: ``title``, ``company_name``, ``location``,
``via``, ``description``, ``extensions``, ``detected_extensions``
(``posted_at``, ``schedule_type``, ``work_from_home``, ``salary``),
``apply_options[] {title, link}``, ``share_link``, ``job_id``.

- ``posted_at``: Google only gives a relative age ("3 days ago",
  "5 hours ago", "Just posted"), in ``detected_extensions.posted_at`` or —
  the format SerpApi returns since late 2026 — as plain text inside
  ``extensions`` (``["8 days ago", "Full–time"]``). Many postings have none. It is converted against the run clock and
  the original label is kept in ``raw_data["posted_at_label"]``. Missing or
  unparseable labels stay None — never guessed.
- ``apply_url``: the first http(s) apply option (tracking params such as
  ``utm_*`` stripped so re-discovery dedupes), else ``share_link``.
  Items with neither are skipped.
- ``via`` (e.g. "LinkedIn", "Naukri.com", "Internshala") is the platform the
  posting came from; it is kept for display/attribution.
- Text arrives double-encoded at times ("â€“" for "–"); that is repaired.
- Salary arrives as free text ("₹15K–₹20K a month") and is NOT parsed into
  numbers; it stays in ``raw_data``.
"""

import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from worker.models.job import DiscoveredJob
from worker.processors.normalizer.pay import parse_pay_text
from worker.sources.resolver import normalize_url

SOURCE_TYPE = "job_board"
SOURCE_NAME = "google_jobs"

_AGE_RE = re.compile(r"(\d+)\s*\+?\s*(minute|min|hour|hr|day|week|month)s?\s+ago", re.IGNORECASE)
_UNIT_HOURS = {"minute": 1 / 60, "min": 1 / 60, "hour": 1, "hr": 1,
               "day": 24, "week": 24 * 7, "month": 24 * 30}
_REMOTE_HINTS = ("remote", "work from home", "work-from-home", "wfh", "anywhere")
_SCHEDULE_RE = re.compile(r"\b(full[\s\-–]?time|part[\s\-–]?time|internship|contractor|temporary|per diem)\b",
                          re.IGNORECASE)


def _text(value: object) -> str:
    return value.strip() if isinstance(value, str) and value.strip() else ""


def fix_mojibake(text: str) -> str:
    """Undo UTF-8 read as cp1252 ("â€“" -> "–"); anything else is returned as is."""
    if not text or not any(marker in text for marker in ("â€", "Ã", "Â")):
        return text
    try:
        return text.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return text


def _extensions(item: dict) -> list:
    values = item.get("extensions")
    return [v.strip() for v in values if isinstance(v, str) and v.strip()] if isinstance(values, list) else []


def _http_url(value: object) -> str:
    text = _text(value)
    if not text:
        return ""
    try:
        parts = urlsplit(text)
    except Exception:
        return ""
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        return ""
    return normalize_url(text) or text


def parse_relative_age(label: object, now: datetime):
    """"3 days ago" -> aware datetime relative to ``now`` (None if unknown)."""
    text = _text(label).lower()
    if not text:
        return None
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    if text in ("just posted", "today", "just now") or text.startswith("today"):
        return now
    if text.startswith("yesterday"):
        return now - timedelta(days=1)
    match = _AGE_RE.search(text)
    if not match:
        return None
    amount = int(match.group(1))
    hours = _UNIT_HOURS.get(match.group(2).lower())
    if hours is None or amount < 0 or amount > 3650:
        return None
    return now - timedelta(hours=amount * hours)


def _via(item: dict) -> str:
    via = _text(item.get("via"))
    return via[4:].strip() if via.lower().startswith("via ") else via


def _apply_url(item: dict) -> str:
    options = item.get("apply_options")
    if isinstance(options, list):
        for option in options:
            if isinstance(option, dict):
                url = _http_url(option.get("link"))
                if url:
                    return url
    return _http_url(item.get("share_link"))


def _is_remote(item: dict, location: str, title: str) -> bool:
    detected = item.get("detected_extensions")
    if isinstance(detected, dict) and detected.get("work_from_home") is True:
        return True
    haystack = f"{location} {title}".lower()
    extensions = item.get("extensions")
    if isinstance(extensions, list):
        haystack += " " + " ".join(e.lower() for e in extensions if isinstance(e, str))
    return any(hint in haystack for hint in _REMOTE_HINTS)


def parse_job(item: dict, now: datetime = None) -> DiscoveredJob:
    """Map one ``jobs_results`` item (raises ValueError when unusable)."""
    if not isinstance(item, dict):
        raise ValueError("job item must be an object")
    title = _text(item.get("title"))
    if not title:
        raise ValueError("job item has no title")
    apply_url = _apply_url(item)
    if not apply_url:
        raise ValueError("job item has no usable link")
    now = now or datetime.now(timezone.utc)
    detected = item.get("detected_extensions") if isinstance(item.get("detected_extensions"), dict) else {}
    location = _text(item.get("location"))
    remote = _is_remote(item, location, title)
    if remote and not location:
        location = "Remote"
    age_label = _text(detected.get("posted_at"))
    if not age_label:
        age_label = next((e for e in _extensions(item) if parse_relative_age(e, now) is not None), "")
    schedule = _text(detected.get("schedule_type"))
    if not schedule:
        found = next((m for m in (_SCHEDULE_RE.search(e) for e in _extensions(item)) if m), None)
        schedule = found.group(1).replace("–", "-").capitalize() if found else ""
    # Google's own salary line ("₹15K–₹20K a month") is known to be pay, so no
    # ₹ marker is needed; the description fallback runs later in the normalizer.
    pay = parse_pay_text(_text(detected.get("salary")), require_marker=False)
    if pay is None:
        pay = next((found for found in (parse_pay_text(e, require_marker=False) for e in _extensions(item)
                                        if re.search(r"\b(a|an|per)\s+(month|year|hour|week|day)\b", e, re.I))
                    if found), None)
    raw = dict(item)
    raw["via"] = _via(item)
    raw["posted_at_label"] = age_label
    share_link = _http_url(item.get("share_link"))
    return DiscoveredJob(
        external_id=_text(item.get("job_id"))[:500],
        title=fix_mojibake(title),
        company_name=fix_mojibake(_text(item.get("company_name"))),
        location=location,
        is_remote=remote,
        employment_type=schedule,
        description=fix_mojibake(_text(item.get("description"))),
        salary_min=pay.minimum if pay else None,
        salary_max=pay.maximum if pay else None,
        salary_currency="INR",
        salary_period=pay.period if pay else None,
        source_type=SOURCE_TYPE,
        source_name=SOURCE_NAME,
        source_url=share_link or apply_url,
        apply_url=apply_url,
        posted_at=parse_relative_age(age_label, now),
        raw_data=raw,
    )


def parse_search_jobs(payload: dict, now: datetime = None) -> list:
    """Map ``jobs_results`` (skips unusable items, never raises)."""
    if not isinstance(payload, dict) or not isinstance(payload.get("jobs_results"), list):
        return []
    parsed = []
    for item in payload["jobs_results"]:
        try:
            parsed.append(parse_job(item, now))
        except (ValueError, AttributeError, TypeError):
            continue
    return parsed
