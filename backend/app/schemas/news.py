"""Hiring-news API response models (Phase 12). Fields map to hiring_news columns."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class NewsItem(BaseModel):
    id: UUID
    url: str
    title: str
    source_domain: Optional[str] = None
    snippet: Optional[str] = None
    company: Optional[str] = None
    opportunity_type: Optional[str] = None  # internship | fresher_hiring | hiring_challenge | other
    summary: Optional[str] = None
    roles: list[str] = Field(default_factory=list)
    eligibility: Optional[str] = None
    deadline: Optional[str] = None
    location_scope: Optional[str] = None
    ai_checked: bool = False  # True when Gemini confirmed and summarized it
    published_at: Optional[datetime] = None
    first_seen_at: Optional[datetime] = None


class NewsFacet(BaseModel):
    name: str
    count: int


class NewsFacets(BaseModel):
    companies: list[NewsFacet] = Field(default_factory=list)
    types: list[NewsFacet] = Field(default_factory=list)


class NewsListResponse(BaseModel):
    items: list[NewsItem] = Field(default_factory=list)
    count: int = 0
    limit: int = 20
    offset: int = 0
    facets: NewsFacets = Field(default_factory=NewsFacets)
