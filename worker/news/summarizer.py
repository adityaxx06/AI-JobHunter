"""Optional Gemini pass over NEW news items: confirm relevance, extract details.

Gated like the job intelligence stage (AI_ENABLED + GEMINI_API_KEY) and
capped per run (NEWS_AI_MAX_ITEMS). Items the model marks irrelevant are
dropped. Items it could not check (an error after the provider's retries, or
over the per-run cap) are held back: not emailed and not stored, so a later
run that finds them again can check them. Unscreened search results proved
too noisy to send (reposts, paid "collab internships").
"""

import json
import logging
from dataclasses import dataclass, field

from ai.prompts.hiring_news import build_news_prompt
from ai.providers.base import AIRequest

logger = logging.getLogger("ai-jobhunter.news.ai")

OPPORTUNITY_TYPES = ("internship", "fresher_hiring", "hiring_challenge", "other")
LOCATION_SCOPES = ("India", "Remote", "Global", "Unknown")


@dataclass
class SummaryOutcome:
    kept: list = field(default_factory=list)
    rejected: int = 0
    analyzed: int = 0
    failed: int = 0
    held: int = 0  # not checked (error or over the cap): left for a later run
    errors: list = field(default_factory=list)


def _short(value: object, limit: int) -> str:
    return value.strip()[:limit] if isinstance(value, str) else ""


def validate_summary(payload: object) -> dict:
    """Validated, size-capped dict (raises ValueError on unusable output)."""
    if not isinstance(payload, dict) or not isinstance(payload.get("relevant"), bool):
        raise ValueError("missing boolean 'relevant'")
    opportunity = payload.get("opportunity_type")
    scope = payload.get("location_scope")
    roles = payload.get("roles") if isinstance(payload.get("roles"), list) else []
    return {
        "relevant": payload["relevant"],
        "company": _short(payload.get("company"), 120),
        "opportunity_type": opportunity if opportunity in OPPORTUNITY_TYPES else "other",
        "roles": [_short(r, 80) for r in roles if _short(r, 80)][:5],
        "eligibility": _short(payload.get("eligibility"), 300),
        "deadline": _short(payload.get("deadline"), 80),
        "location_scope": scope if scope in LOCATION_SCOPES else "Unknown",
        "summary": _short(payload.get("summary"), 400),
    }


def summarize_items(items: list, provider, max_items: int) -> SummaryOutcome:
    """Analyze up to ``max_items`` items; the rest pass through unchanged."""
    outcome = SummaryOutcome()
    for index, item in enumerate(items or []):
        if index >= max(0, int(max_items)):
            outcome.held += 1
            continue
        outcome.analyzed += 1
        prompt = build_news_prompt(item.title, item.snippet, item.source_domain,
                                   item.published_at.date().isoformat() if item.published_at else "")
        try:
            data = validate_summary(json.loads(provider.generate(AIRequest(prompt=prompt)).text))
        except Exception as exc:
            outcome.failed += 1
            outcome.held += 1
            kind = getattr(exc, "kind", "") or type(exc).__name__
            outcome.errors.append(f"news AI check failed ({kind}) — item held for a later run")
            continue
        if not data["relevant"]:
            outcome.rejected += 1
            continue
        item.ai_checked = True
        item.company_name = data["company"]
        item.opportunity_type = data["opportunity_type"]
        item.summary = data["summary"]
        item.details = {k: data[k] for k in ("roles", "eligibility", "deadline", "location_scope")}
        outcome.kept.append(item)
    return outcome
