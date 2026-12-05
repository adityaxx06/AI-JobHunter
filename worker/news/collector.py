"""Hiring-news collection: rotate queries -> Tavily news -> screen -> dedupe.

Pure screening logic (no AI) decides what is plausibly a hiring announcement:
the title or snippet must mention hiring/internship terms, and titles about
layoffs, results or stock moves are dropped. Gemini (optional, see
summarizer.py) then confirms relevance and extracts details for new items.
"""

import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlsplit

from worker.news import config as news_config
from worker.processors.ranking.eligibility import parse_posted_at
from worker.sources.resolver import normalize_url
from worker.utils.rotation import select_rotating

logger = logging.getLogger("ai-jobhunter.news")

#: Whole-word terms (so "intern" never matches "international").
HIRING_TERMS = (
    "intern", "interns", "internship", "internships", "hiring", "recruit",
    "recruits", "recruitment", "recruiting", "fresher", "freshers",
    "off campus", "off-campus", "campus drive", "hiring drive", "walk-in",
    "graduate program", "graduate programme", "graduate engineer", "trainee",
    "trainees", "apply now", "applications open", "registration open",
    "registrations open", "job openings", "openings", "vacancies", "nqt",
    "hackathon", "hiring challenge",
)

#: Title-level noise: news about cuts, money or legal trouble is not an opportunity.
NEGATIVE_TITLE_TERMS = (
    "layoff", "layoffs", "lay off", "laid off", "job cuts", "sacked", "fired",
    "retrench", "retrenchment", "lawsuit", "share price", "shares", "stock",
    "stocks", "q1", "q2", "q3", "q4", "quarterly results", "earnings", "profit",
    "revenue", "fake job", "fake jobs", "scam", "fraud",
)


def _term_regex(terms: tuple):
    return re.compile(r"\b(?:" + "|".join(re.escape(t) for t in terms) + r")\b")


_HIRING_RE = _term_regex(HIRING_TERMS)
_NEGATIVE_RE = _term_regex(NEGATIVE_TITLE_TERMS)
_TOKEN_RE = re.compile(r"[a-z0-9]+")


@dataclass
class NewsItem:
    url: str = ""
    title: str = ""
    snippet: str = ""
    source_domain: str = ""
    published_at: Optional[datetime] = None
    query: str = ""
    company_name: str = ""
    opportunity_type: str = ""
    summary: str = ""
    details: dict = field(default_factory=dict)
    ai_checked: bool = False
    db_id: str = ""


@dataclass
class NewsCollection:
    queries: list = field(default_factory=list)
    results_found: int = 0
    screened_out: int = 0
    duplicates: int = 0
    blocked: int = 0  # social / messaging domains
    items: list = field(default_factory=list)
    errors: list = field(default_factory=list)


def build_queries(companies: list = None, extra: list = None) -> list:
    """Full rotation list: generic first, then one query per company."""
    queries = list(news_config.GENERIC_QUERIES)
    queries.extend(extra if extra is not None else news_config.get_extra_queries())
    for company in (companies if companies is not None else news_config.get_companies()):
        queries.append(f"{company} hiring freshers internship")
    return queries


def is_hiring_news(title: str, snippet: str) -> bool:
    """Deterministic screen: hiring terms present, no negative title terms."""
    lowered_title = (title or "").lower()
    if _NEGATIVE_RE.search(lowered_title):
        return False
    return bool(_HIRING_RE.search(f"{lowered_title} {(snippet or '').lower()}"))


def title_key(title: str) -> str:
    """Loose identity for the same story syndicated across outlets."""
    return " ".join(_TOKEN_RE.findall((title or "").lower())[:10])


def _domain(url: str) -> str:
    try:
        host = (urlsplit(url).hostname or "").lower()
    except Exception:
        return ""
    return host[4:] if host.startswith("www.") else host


def is_blocked_domain(domain: str, blocked) -> bool:
    """True for a blocked domain or any of its subdomains (m.facebook.com)."""
    domain = (domain or "").lower()
    return any(domain == d or domain.endswith("." + d) for d in blocked or ())


def _clean_snippet(text: str) -> str:
    """Search snippets can carry markdown headings and runs of whitespace."""
    text = re.sub(r"(^|\s)#{1,6}\s+", " ", text or "")
    return re.sub(r"\s+", " ", text).strip()


def to_news_item(result, query: str) -> Optional[NewsItem]:
    """SearchResult -> NewsItem (None when the URL is unusable)."""
    url = normalize_url(getattr(result, "url", ""))
    if not url:
        return None
    raw = getattr(result, "raw_data", {}) or {}
    published = parse_posted_at(raw.get("published_date")) if isinstance(raw, dict) else None
    if published is None and isinstance(raw, dict) and isinstance(raw.get("published_date"), str):
        published = _parse_rfc2822(raw["published_date"])
    return NewsItem(
        url=url,
        title=(getattr(result, "title", "") or "").strip()[:300],
        snippet=_clean_snippet(getattr(result, "snippet", "") or "")[:1200],
        source_domain=_domain(url),
        published_at=published,
        query=query,
    )


def _parse_rfc2822(value: str):
    """Tavily news dates may arrive as RFC 2822 ("Tue, 02 Dec 2026 10:00:00 GMT")."""
    from email.utils import parsedate_to_datetime

    try:
        parsed = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        return None
    if parsed is None:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def collect_news(provider, queries: list = None, per_run: int = None, now: datetime = None,
                 max_results: int = 10, blocked_domains=None) -> NewsCollection:
    """Run this slot's news queries and return screened, deduplicated items."""
    outcome = NewsCollection()
    blocked = news_config.get_blocked_domains() if blocked_domains is None else tuple(blocked_domains)
    all_queries = queries if queries is not None else build_queries()
    per_run = per_run if per_run is not None else news_config.get_queries_per_run()
    outcome.queries = select_rotating(all_queries, per_run, now)
    seen_urls, seen_titles = set(), set()
    for query in outcome.queries:
        try:
            results = provider.search(query, max_results=max_results) or []
        except Exception as exc:
            outcome.errors.append(f"news query '{query}': {type(exc).__name__}: {exc}")
            logger.warning("news query failed: %s", type(exc).__name__)
            continue
        outcome.results_found += len(results)
        for result in results:
            item = to_news_item(result, query)
            if item is not None and is_blocked_domain(item.source_domain, blocked):
                outcome.blocked += 1
                continue
            if item is None or not is_hiring_news(item.title, item.snippet):
                outcome.screened_out += 1
                continue
            key = title_key(item.title)
            if item.url in seen_urls or (key and key in seen_titles):
                outcome.duplicates += 1
                continue
            seen_urls.add(item.url)
            if key:
                seen_titles.add(key)
            outcome.items.append(item)
    return outcome
