"""Apply kit: tailored help for applying to one job, made on request.

One Gemini call per request, never automatic. Uses the profile's skills,
roles, education, level and (after migration 004) projects & experience, plus
the job and its stored match notes. The candidate's name, email and phone are
never sent. The model's answer is checked before it is returned: skills to
highlight must exist in the profile, gaps must not, and every list and text
is capped.

The ai package is imported lazily (inside ``_generate``), so the rest of the
API never loads an AI provider.
"""

import json
import logging
import os
import sys
import threading
import time
from datetime import datetime, timezone

from app.core.config import get_settings
from app.db.repositories import jobs as jobs_repo
from app.db.repositories import matches as matches_repo
from app.db.repositories import profiles as profiles_repo

logger = logging.getLogger("ai-jobhunter.apply-kit")

_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

# A second request for the same job within this many seconds is refused
# (double clicks would otherwise spend two calls of the free Gemini quota).
COOLDOWN_SECONDS = 15
_recent: dict = {}
_lock = threading.Lock()

MAX_HIGHLIGHTS = 6
MAX_GAPS = 4
MAX_POINTS = 4
MAX_QUESTIONS = 6


class ApplyKitError(Exception):
    """A failure with a code, a message for people and an HTTP status."""

    def __init__(self, code: str, message: str, status: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _ensure_repo_root() -> None:
    """The shared ``ai`` package lives at the repo root, outside backend/."""
    if _REPO_ROOT not in sys.path:
        sys.path.insert(0, _REPO_ROOT)


def _generate(prompt: str) -> str:
    """One Gemini call; returns the raw JSON text."""
    _ensure_repo_root()
    from ai.providers.base import AIRequest
    from ai.providers.gemini import GeminiError, GeminiProvider

    settings = get_settings()
    # The key comes from the backend's settings (.env), not only the process
    # environment, which uvicorn does not fill from .env.
    provider = GeminiProvider(api_key=settings.gemini_api_key, model=settings.gemini_model, timeout=60.0)
    if not provider.is_configured():
        raise ApplyKitError("ai_unavailable", "AI is not set up: add GEMINI_API_KEY to .env, then restart the API.", 503)
    try:
        return provider.generate(AIRequest(prompt=prompt, schema_name="apply_kit")).text
    except GeminiError as exc:
        logger.warning("apply kit: gemini %s", exc.kind)
        if exc.kind == "rate_limited":
            raise ApplyKitError("rate_limited", "Gemini's free-tier limit was reached. Try again in a minute.", 503)
        raise ApplyKitError("ai_unavailable", "Gemini didn't answer. Try again in a moment.", 503)


def _text(value: object, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _key(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def normalize_kit(payload: object, profile_skills: list, has_projects: bool) -> dict:
    """Check and trim the model's answer. Raises ApplyKitError when unusable."""
    if not isinstance(payload, dict):
        raise ApplyKitError("invalid_output", "The AI returned something unusable. Try again.", 502)
    own = {_key(name): name for name in profile_skills if isinstance(name, str) and name.strip()}

    highlights, seen = [], set()
    for item in payload.get("highlight_skills") or []:
        if not isinstance(item, str):
            continue
        key = _key(item)
        if key in own and key not in seen:  # only skills the candidate really listed
            seen.add(key)
            highlights.append(own[key])
    highlights = highlights[:MAX_HIGHLIGHTS]

    gaps = []
    for item in payload.get("gaps") or []:
        if not isinstance(item, dict):
            continue
        skill, advice = _text(item.get("skill"), 80), _text(item.get("advice"), 300)
        if skill and advice and _key(skill) not in own:
            gaps.append({"skill": skill, "advice": advice})
    gaps = gaps[:MAX_GAPS]

    points = []
    if has_projects:
        points = [p for p in (_text(v, 300) for v in payload.get("resume_points") or []) if p][:MAX_POINTS]

    questions = []
    for item in payload.get("interview_questions") or []:
        if not isinstance(item, dict):
            continue
        question, hint = _text(item.get("question"), 300), _text(item.get("hint"), 300)
        if question:
            questions.append({"question": question, "hint": hint})
    questions = questions[:MAX_QUESTIONS]

    kit = {
        "fit_summary": _text(payload.get("fit_summary"), 700),
        "highlight_skills": highlights,
        "gaps": gaps,
        "resume_points": points,
        "cover_note": _text(payload.get("cover_note"), 1200),
        "interview_questions": questions,
    }
    if not kit["fit_summary"] and not kit["cover_note"] and not questions:
        raise ApplyKitError("invalid_output", "The AI returned an empty answer. Try again.", 502)
    return kit


def _claim(profile_id: str, job_id: str) -> None:
    key = (profile_id, job_id)
    now = time.monotonic()
    with _lock:
        last = _recent.get(key)
        if last is not None and now - last < COOLDOWN_SECONDS:
            raise ApplyKitError("too_soon", "This kit was requested a moment ago. Wait a few seconds.", 429)
        _recent[key] = now
        for old in [k for k, t in _recent.items() if now - t > 600]:
            _recent.pop(old, None)


def generate_apply_kit(profile_id: str, job_id: str) -> dict:
    """Build the kit for one job. Database errors propagate (the route maps them to 503)."""
    _ensure_repo_root()
    from ai.prompts.apply_kit import build_apply_kit_prompt  # prompt text only, no provider

    profile = profiles_repo.get_profile(profile_id)
    if profile is None:
        raise ApplyKitError("not_found", "Profile not found.", 404)
    job = jobs_repo.get_job(job_id)
    if job is None:
        raise ApplyKitError("not_found", "Job not found.", 404)
    skill_rows = profiles_repo.list_profile_skills(profile_id) or []
    role_rows = profiles_repo.list_target_roles(profile_id) or []
    match = matches_repo.get_match(profile_id, job_id)

    skills = [r.get("skill_name") for r in skill_rows if not r.get("is_learning") and r.get("skill_name")]
    learning = [r.get("skill_name") for r in skill_rows if r.get("is_learning") and r.get("skill_name")]
    projects = (profile.get("projects_experience") or "").strip()
    candidate = {
        "education": profile.get("education"),
        "experience_level": profile.get("experience_level"),
        "skills": skills,
        "learning": learning,
        "target_roles": [r.get("role_name") for r in role_rows if r.get("role_name")],
        "projects_experience": projects or None,
    }
    prompt = build_apply_kit_prompt(candidate, job, match)

    _claim(profile_id, job_id)
    raw = _generate(prompt)
    try:
        payload = json.loads(raw)
    except (TypeError, ValueError):
        logger.warning("apply kit: model output was not JSON")
        raise ApplyKitError("invalid_output", "The AI returned something unusable. Try again.", 502)
    return {
        "profile_id": profile_id,
        "job_id": job_id,
        "generated_at": datetime.now(timezone.utc),
        "used_projects": bool(projects),
        # Only skills the candidate has (not ones still being learned) may be highlighted.
        "kit": normalize_kit(payload, skills, bool(projects)),
    }
