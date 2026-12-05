"""Apply kit response: tailored application help for one job."""

from datetime import datetime
from typing import List

from pydantic import BaseModel


class KitGap(BaseModel):
    skill: str
    advice: str


class KitQuestion(BaseModel):
    question: str
    hint: str = ""


class ApplyKit(BaseModel):
    fit_summary: str = ""
    highlight_skills: List[str] = []
    gaps: List[KitGap] = []
    # Empty unless the profile has projects & experience (migration 004).
    resume_points: List[str] = []
    cover_note: str = ""
    interview_questions: List[KitQuestion] = []


class ApplyKitResponse(BaseModel):
    profile_id: str
    job_id: str
    generated_at: datetime
    used_projects: bool
    kit: ApplyKit
