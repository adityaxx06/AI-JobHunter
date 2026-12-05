"""Dashboard insights response models (read-only aggregates)."""

from datetime import date
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class DayCount(BaseModel):
    date: date
    count: int


class NamedCount(BaseModel):
    name: str
    count: int


class InsightsResponse(BaseModel):
    profile_id: UUID
    days: int
    timezone: str
    #: New jobs per day for the period, oldest first, zero-filled (India time).
    jobs_per_day: list[DayCount] = Field(default_factory=list)
    #: Every job in the database (all time); everything below covers only the period.
    total_jobs: int = 0
    #: Jobs first seen in the period, and in the equally long period just before it.
    jobs_in_period: int = 0
    jobs_previous_period: int = 0
    #: This profile's AI evaluations of jobs found in the period.
    analyzed_jobs: int = 0
    average_match: Optional[int] = None
    recommendations: list[NamedCount] = Field(default_factory=list)
    top_locations: list[NamedCount] = Field(default_factory=list)
    top_companies: list[NamedCount] = Field(default_factory=list)
    missing_skills: list[NamedCount] = Field(default_factory=list)
