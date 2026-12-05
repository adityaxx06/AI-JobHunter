"""Hiring-news repository (Phase 12, read-only).

Reads ``public.hiring_news`` (migration 002), which the worker's daily run
fills: Tavily news search -> keyword screen -> Gemini check/summary. The API
never writes here. Every value is parameterized; LIKE wildcards in user text
are escaped so a search for "50%" matches literally.
"""

from typing import Optional

from app.db import connection as db
from app.db.repositories.jobs import _escape_like

#: The date a story is filed under: the outlet's date when known, else when we found it.
_STORY_DATE = "COALESCE(n.published_at, n.first_seen_at)"
#: A story the AI could not classify counts as "other" (filters and facet counts agree).
_TYPE = "COALESCE(NULLIF(n.opportunity_type, ''), 'other')"


def _filters(search: str, company: str, opportunity_type: str, days: int) -> tuple[str, list]:
    clauses = [f"{_STORY_DATE} >= NOW() - make_interval(days => %s)"]
    params: list = [int(days)]
    if search.strip():
        like = f"%{_escape_like(search.strip())}%"
        clauses.append("(n.title ILIKE %s ESCAPE '\\' OR n.summary ILIKE %s ESCAPE '\\' "
                       "OR n.company_name ILIKE %s ESCAPE '\\' OR n.snippet ILIKE %s ESCAPE '\\')")
        params.extend([like, like, like, like])
    if company.strip():
        clauses.append("lower(n.company_name) = lower(%s)")
        params.append(company.strip())
    if opportunity_type.strip():
        clauses.append(f"{_TYPE} = %s")
        params.append(opportunity_type.strip())
    return " AND ".join(clauses), params


def list_news(search: str = "", company: str = "", opportunity_type: str = "",
              days: int = 30, limit: int = 20, offset: int = 0) -> tuple[list[dict], int]:
    """(rows, total matching) newest first."""
    where, params = _filters(search, company, opportunity_type, days)
    rows = db.fetch_all(
        f"""SELECT n.id, n.url, n.title, n.source_domain, n.snippet, n.company_name,
                   n.opportunity_type, n.summary, n.details, n.published_at,
                   n.first_seen_at, COUNT(*) OVER () AS total_count
            FROM public.hiring_news n
            WHERE {where}
            ORDER BY {_STORY_DATE} DESC, n.first_seen_at DESC
            LIMIT %s OFFSET %s""",
        tuple(params + [int(limit), int(offset)]),
    ) or []
    total = int(rows[0]["total_count"]) if rows else 0
    return rows, total


def news_facets(days: int = 30) -> dict:
    """Counts per company and per opportunity type (for filter chips)."""
    where, params = _filters("", "", "", days)
    companies = db.fetch_all(
        f"""SELECT n.company_name AS name, COUNT(*) AS count
            FROM public.hiring_news n
            WHERE {where} AND COALESCE(n.company_name, '') <> ''
            GROUP BY n.company_name
            ORDER BY COUNT(*) DESC, n.company_name
            LIMIT 30""",
        tuple(params),
    ) or []
    types = db.fetch_all(
        f"""SELECT {_TYPE} AS name, COUNT(*) AS count
            FROM public.hiring_news n
            WHERE {where}
            GROUP BY 1
            ORDER BY COUNT(*) DESC""",
        tuple(params),
    ) or []
    return {"companies": companies, "types": types}


def details_of(row: dict) -> dict:
    """``details`` JSONB as a dict (psycopg already decodes JSONB; be tolerant)."""
    value: Optional[object] = row.get("details")
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        import json

        try:
            decoded = json.loads(value)
        except ValueError:
            return {}
        return decoded if isinstance(decoded, dict) else {}
    return {}
