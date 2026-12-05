"""Which new jobs make it into the email (pure, deterministic, testable).

Remote-first policy (the user's choice):

1. Geography — foreign-restricted roles never qualify (shared rule).
2. Role fit — the existing deterministic prefilter (software/AI roles,
   fresher-level; senior titles and 3+ years rejected).
3. Freshness — when a posting date is known it must be within
   LATEST_MAX_AGE_DAYS (default 7). Unknown dates are allowed because the
   job was first seen within the digest lookback window, and are labelled.
4. Quality — the stored Gemini match/trust scores when the job was analyzed,
   otherwise the prefilter's preliminary scores. Gemini "AVOID" and low trust
   (scam signals) are dropped.
5. Buckets — remote roles need NOTIFY_MIN_SCORE (default 60); India
   on-site/hybrid roles, or roles whose location is not stated, need the
   stricter NOTIFY_ONSITE_MIN_SCORE (default 70) — "only if it's good".
"""

import os
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from worker.processors.filter.geography import india_verdict
from worker.processors.intelligence.prefilter import prefilter_job
from worker.processors.normalizer.pay import format_pay, monthly_range
from worker.processors.ranking import eligibility


@dataclass
class DigestSettings:
    min_score_remote: int = 60
    min_score_onsite: int = 70
    min_trust: int = 50
    max_age_days: int = 7
    max_remote: int = 20
    max_onsite: int = 8
    include_onsite: bool = True
    lookback_days: int = 3

    @classmethod
    def from_env(cls, env=None) -> "DigestSettings":
        source = os.environ if env is None else env

        def num(key, default, low, high):
            try:
                return max(low, min(high, int(str(source.get(key, default)))))
            except (TypeError, ValueError):
                return default

        flag = str(source.get("NOTIFY_INCLUDE_ONSITE", "true")).strip().lower()
        return cls(
            min_score_remote=num("NOTIFY_MIN_SCORE", 60, 0, 100),
            min_score_onsite=num("NOTIFY_ONSITE_MIN_SCORE", 70, 0, 100),
            min_trust=num("NOTIFY_MIN_TRUST", 50, 0, 100),
            max_age_days=eligibility.get_max_age_days(source),
            max_remote=num("NOTIFY_MAX_JOBS", 20, 1, 100),
            max_onsite=num("NOTIFY_MAX_ONSITE", 8, 0, 50),
            include_onsite=flag in ("1", "true", "yes", "on"),
            lookback_days=num("NOTIFY_LOOKBACK_DAYS", 3, 1, 30),
        )


@dataclass
class DigestJob:
    job_id: Optional[str] = None
    title: str = ""
    company_name: str = ""
    location: str = ""
    is_remote: bool = False
    posted_at: Optional[datetime] = None
    apply_url: str = ""
    via: str = ""
    source_names: list = field(default_factory=list)
    employment_type: str = ""
    score: int = 0
    score_source: str = "rules"  # "ai" | "rules"
    trust: int = 0
    recommendation: str = ""
    reason: str = ""
    strengths: list = field(default_factory=list)
    missing_skills: list = field(default_factory=list)
    salary_text: str = ""
    bucket: str = "remote"  # "remote" | "india"
    geo_reason: str = ""


@dataclass
class DigestSelection:
    remote: list = field(default_factory=list)
    india: list = field(default_factory=list)
    skipped: dict = field(default_factory=dict)  # reason -> count
    considered: int = 0

    @property
    def jobs(self) -> list:
        return list(self.remote) + list(self.india)

    def _skip(self, reason: str) -> None:
        self.skipped[reason] = self.skipped.get(reason, 0) + 1


def _salary_text(row: dict, minimum_stipend: Optional[int] = None) -> str:
    """"₹15k–20k/month"; "Pay not listed" only when a minimum stipend is set."""
    text = format_pay(row.get("salary_min"), row.get("salary_max"),
                      row.get("salary_currency") or "INR", row.get("salary_period"))
    return text or ("Pay not listed" if minimum_stipend else "")


def _minimum_stipend(candidate: dict) -> Optional[int]:
    value = candidate.get("minimum_stipend")
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else None


def _ident(value) -> str:
    """Loose identity: "Unilog" == "unilog", "Intern – CX1" == "Intern - CX1"."""
    return "".join(ch for ch in str(value or "").lower() if ch.isalnum())


def _same_listing(a: "DigestJob", b: "DigestJob") -> bool:
    """Same company + title, and compatible places ("Telangana" ⊂ "Hyderabad, Telangana")."""
    company, title = _ident(a.company_name), _ident(a.title)
    if not company or not title or (company, title) != (_ident(b.company_name), _ident(b.title)):
        return False
    if a.is_remote and b.is_remote:
        return True
    here, there = _ident(a.location), _ident(b.location)
    return bool(here and there and (here in there or there in here))


def _list(value) -> list:
    return [str(v) for v in value if v] if isinstance(value, list) else []


def select_digest_jobs(rows: list, candidate: dict, now: datetime = None,
                       settings: DigestSettings = None) -> DigestSelection:
    """Apply the remote-first policy to candidate rows (dicts)."""
    settings = settings or DigestSettings()
    now = now or datetime.now(timezone.utc)
    candidate = candidate or {}
    minimum_stipend = _minimum_stipend(candidate)
    selection = DigestSelection()
    seen = set()
    for row in rows or []:
        key = row.get("job_id") or row.get("apply_url") or row.get("title")
        if key in seen:
            continue
        seen.add(key)
        selection.considered += 1
        location = row.get("location") or ""
        is_remote = bool(row.get("is_remote"))
        geo, geo_reason = india_verdict(location, is_remote)
        if geo == "excluded":
            selection._skip("outside India")
            continue
        view = eligibility.build_job_view(row)
        view["source_types"] = _list(row.get("source_types"))
        pre = prefilter_job(view, candidate)
        if not pre.eligible_for_ai:
            selection._skip("role/seniority mismatch")
            continue
        if minimum_stipend:
            # Known pay below the minimum is left out; unknown pay is kept
            # (most listings do not state it) and labelled in the email.
            monthly = monthly_range(row.get("salary_min"), row.get("salary_max"),
                                    row.get("salary_currency") or "INR", row.get("salary_period"))
            if monthly is not None and monthly[1] < minimum_stipend:
                selection._skip("pay below your minimum stipend")
                continue
        posted = eligibility.parse_posted_at(row.get("posted_at"))
        if posted is not None:
            fresh, _ = eligibility.check_freshness(posted, now, settings.max_age_days)
            if not fresh:
                selection._skip("older than max age")
                continue
        match = row.get("match_score")
        if isinstance(match, int) and not isinstance(match, bool):
            score, source = match, "ai"
            trust = row.get("trust_score") if isinstance(row.get("trust_score"), int) else pre.preliminary_trust
            if (row.get("recommendation") or "").upper() == "AVOID":
                selection._skip("AI advised avoid")
                continue
        else:
            score, source, trust = pre.preliminary_match, "rules", pre.preliminary_trust
        if trust < settings.min_trust:
            selection._skip("low trust")
            continue
        bucket = "remote" if is_remote else "india"
        if bucket == "india" and not settings.include_onsite:
            selection._skip("on-site disabled")
            continue
        if bucket == "india" and geo != "eligible" and location.strip():
            # On-site roles must be verifiably in India; only a missing
            # location (search leads) may stay, under the stricter threshold.
            selection._skip("on-site outside India")
            continue
        threshold = settings.min_score_remote if bucket == "remote" else settings.min_score_onsite
        if score < threshold:
            selection._skip("below score threshold")
            continue
        reason = (row.get("reason") or "").strip() if source == "ai" else "; ".join(pre.reasons[:3])
        job = DigestJob(
            job_id=row.get("job_id"), title=row.get("title") or "",
            company_name=row.get("company_name") or "", location=location or "Not stated",
            is_remote=is_remote, posted_at=posted, apply_url=row.get("apply_url") or "",
            via=(row.get("via") or "").strip(), source_names=_list(row.get("source_names")),
            employment_type=row.get("employment_type") or "", score=int(score),
            score_source=source, trust=int(trust), recommendation=row.get("recommendation") or "",
            reason=reason[:400], strengths=_list(row.get("strengths"))[:3],
            missing_skills=_list(row.get("missing_skills"))[:3],
            salary_text=_salary_text(row, minimum_stipend),
            bucket=bucket, geo_reason=geo_reason,
        )
        (selection.remote if bucket == "remote" else selection.india).append(job)

    def order(job: DigestJob):
        stamp = job.posted_at.timestamp() if job.posted_at else 0.0
        return (-job.score, -stamp, job.title.lower())

    selection.remote.sort(key=order)
    selection.india.sort(key=order)
    # The same posting often arrives from two sites (company page + Indeed);
    # keep the best-scored copy, preferring the remote bucket.
    chosen = []
    for bucket in (selection.remote, selection.india):
        unique = []
        for job in bucket:
            if any(_same_listing(job, other) for other in chosen):
                selection._skip("same job on another site")
                continue
            chosen.append(job)
            unique.append(job)
        bucket[:] = unique
    if len(selection.remote) > settings.max_remote:
        selection.skipped["over email cap"] = selection.skipped.get("over email cap", 0) + len(selection.remote) - settings.max_remote
        selection.remote = selection.remote[: settings.max_remote]
    if len(selection.india) > settings.max_onsite:
        selection.skipped["over email cap"] = selection.skipped.get("over email cap", 0) + len(selection.india) - settings.max_onsite
        selection.india = selection.india[: settings.max_onsite]
    return selection


def rows_from_normalized(jobs: list) -> list:
    """In-memory NormalizedJobs -> candidate rows (dry-run previews, no DB)."""
    rows = []
    for norm in jobs or []:
        original = getattr(norm, "original", norm)
        raw = original.raw_data if isinstance(original.raw_data, dict) else {}
        rows.append({
            "job_id": None, "title": original.title, "description": original.description,
            "location": original.location, "is_remote": bool(getattr(norm, "is_remote", original.is_remote)),
            "employment_type": original.employment_type, "experience_level": original.experience_level,
            "skills": list(original.skills or []), "apply_url": original.apply_url,
            "posted_at": original.posted_at, "salary_min": original.salary_min,
            "salary_max": original.salary_max, "salary_currency": original.salary_currency,
            "salary_period": getattr(original, "salary_period", None),
            "company_name": original.company_name, "source_names": [original.source_name],
            "source_types": [original.source_type], "via": raw.get("via") or "",
        })
    return rows
