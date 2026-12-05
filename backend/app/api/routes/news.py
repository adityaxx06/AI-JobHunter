"""Hiring-news endpoint (Phase 12, read-only).

``GET /api/news`` lists company hiring announcements the worker collected
(internship programs, fresher drives, hiring challenges), newest first, with
search / company / type / recency filters and facet counts for filter chips.
"""

from typing import Literal, Optional

from fastapi import APIRouter, Query

from app.api.deps import db_unavailable
from app.db.repositories import news as repo
from app.schemas.news import NewsFacet, NewsFacets, NewsItem, NewsListResponse

router = APIRouter()

OpportunityType = Literal["internship", "fresher_hiring", "hiring_challenge", "other"]


def _text(value: object) -> Optional[str]:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _to_item(row: dict) -> NewsItem:
    details = repo.details_of(row)
    roles = details.get("roles") if isinstance(details.get("roles"), list) else []
    summary = _text(row.get("summary"))
    return NewsItem(
        id=row["id"],
        url=row["url"],
        title=row["title"],
        source_domain=_text(row.get("source_domain")),
        snippet=_text(row.get("snippet")),
        company=_text(row.get("company_name")),
        opportunity_type=_text(row.get("opportunity_type")),
        summary=summary,
        roles=[str(r) for r in roles if isinstance(r, str) and r.strip()][:5],
        eligibility=_text(details.get("eligibility")),
        deadline=_text(details.get("deadline")),
        location_scope=_text(details.get("location_scope")),
        ai_checked=summary is not None,
        published_at=row.get("published_at"),
        first_seen_at=row.get("first_seen_at"),
    )


@router.get("/news", response_model=NewsListResponse)
def list_news(
    search: str = Query("", max_length=100),
    company: str = Query("", max_length=120),
    type: Optional[OpportunityType] = Query(None),
    days: int = Query(30, ge=1, le=365),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=10000),
) -> NewsListResponse:
    """Hiring news, newest first (by published date, else discovery date)."""
    try:
        rows, total = repo.list_news(search, company, type or "", days, limit, offset)
        facets = repo.news_facets(days)
    except Exception as exc:
        raise db_unavailable(exc)
    return NewsListResponse(
        items=[_to_item(row) for row in rows],
        count=total,
        limit=limit,
        offset=offset,
        facets=NewsFacets(
            companies=[NewsFacet(name=str(f["name"]), count=int(f["count"])) for f in facets.get("companies", [])],
            types=[NewsFacet(name=str(f["name"]), count=int(f["count"])) for f in facets.get("types", [])],
        ),
    )
