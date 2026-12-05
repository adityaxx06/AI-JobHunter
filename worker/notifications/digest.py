"""Email digest rendering: subject + HTML + plain text (pure functions).

Sections, in the user's priority order: interviews coming up, remote roles,
strong India on-site/hybrid roles, hiring news, then (mornings only)
applications worth a follow-up. Every value is HTML-escaped and
only http(s) links are rendered. Adzuna's terms require a visible
"Adzuna" credit linking to the local site whenever its listings appear.
"""

import html
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urlsplit

from worker.sources.adzuna import config as adzuna_config

ACCENT = "#4f46e5"
MUTED = "#6b7280"
OPPORTUNITY_LABELS = {"internship": "Internship", "fresher_hiring": "Fresher hiring",
                      "hiring_challenge": "Hiring challenge", "other": "Hiring news"}


@dataclass
class Digest:
    subject: str
    text: str
    html: str
    job_count: int
    news_count: int
    follow_up_count: int = 0
    upcoming_count: int = 0

    @property
    def empty(self) -> bool:
        # An interview coming up is worth an email on its own; a follow-up
        # reminder is not (it rides along with the next digest instead).
        return self.job_count == 0 and self.news_count == 0 and self.upcoming_count == 0


def _e(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def _safe_url(url: object) -> str:
    try:
        parts = urlsplit(str(url or ""))
    except Exception:
        return ""
    return str(url) if parts.scheme in ("http", "https") and parts.hostname else ""


def age_label(posted_at, now: datetime) -> str:
    if not posted_at:
        return "date not stated"
    if posted_at.tzinfo is None:
        posted_at = posted_at.replace(tzinfo=timezone.utc)
    days = int((now - posted_at).total_seconds() // 86400)
    if days <= 0:
        return "posted today"
    return "posted 1 day ago" if days == 1 else f"posted {days} days ago"


def slot_label(local_now: datetime) -> str:
    return "Morning" if local_now.hour < 15 else "Evening"


def _source_label(job) -> str:
    if job.via:
        return job.via
    names = [n.replace("_", " ").title() for n in job.source_names if n]
    return ", ".join(names)


def _job_meta(job, now: datetime) -> list:
    parts = [job.location or "Not stated", age_label(job.posted_at, now)]
    if job.employment_type:
        parts.append(job.employment_type)
    if job.salary_text:
        parts.append(job.salary_text)
    source = _source_label(job)
    if source:
        parts.append(f"via {source}")
    return parts


def _job_html(job, now: datetime) -> str:
    url = _safe_url(job.apply_url)
    title = _e(job.title)
    title_html = f'<a href="{_e(url)}" style="color:{ACCENT};text-decoration:none">{title}</a>' if url else title
    company = f" — {_e(job.company_name)}" if job.company_name else ""
    score_note = "AI match" if job.score_source == "ai" else "rule match"
    lines = [
        f'<div style="padding:12px 0;border-bottom:1px solid #e5e7eb">',
        f'<div style="font-size:16px;font-weight:600">{title_html}{company}</div>',
        f'<div style="color:{MUTED};font-size:13px;margin-top:2px">{" · ".join(_e(p) for p in _job_meta(job, now))}</div>',
        f'<div style="font-size:13px;margin-top:4px"><b>{job.score}</b> {score_note}'
        + (f" — {_e(job.reason)}" if job.reason else "") + "</div>",
    ]
    if job.missing_skills:
        lines.append(f'<div style="color:{MUTED};font-size:12px">To brush up: {_e(", ".join(job.missing_skills))}</div>')
    if url:
        lines.append(f'<div style="margin-top:6px"><a href="{_e(url)}" style="font-size:13px;color:{ACCENT}">Apply →</a></div>')
    lines.append("</div>")
    return "".join(lines)


def _job_text(job, now: datetime) -> str:
    company = f" — {job.company_name}" if job.company_name else ""
    lines = [f"* {job.title}{company}", "  " + " · ".join(_job_meta(job, now)),
             f"  {job.score} {'AI match' if job.score_source == 'ai' else 'rule match'}"
             + (f" — {job.reason}" if job.reason else "")]
    if job.apply_url:
        lines.append(f"  Apply: {job.apply_url}")
    return "\n".join(lines)


def _news_value(item, key: str, default=""):
    return item.get(key, default) if isinstance(item, dict) else getattr(item, key, default)


def _news_meta(item) -> list:
    parts = []
    kind = OPPORTUNITY_LABELS.get(_news_value(item, "opportunity_type") or "", "")
    if kind:
        parts.append(kind)
    company = _news_value(item, "company_name")
    if company:
        parts.append(company)
    details = _news_value(item, "details", {}) or {}
    if isinstance(details, dict):
        if details.get("deadline"):
            parts.append(f"deadline {details['deadline']}")
        if details.get("location_scope") and details["location_scope"] != "Unknown":
            parts.append(details["location_scope"])
    published = _news_value(item, "published_at")
    if isinstance(published, datetime):
        parts.append(published.strftime("%d %b"))
    domain = _news_value(item, "source_domain")
    if domain:
        parts.append(domain)
    return parts


def _news_body(item) -> str:
    summary = _news_value(item, "summary") or _news_value(item, "snippet") or ""
    summary = " ".join(str(summary).split())
    return summary[:280] + ("…" if len(summary) > 280 else "")


def _news_html(item) -> str:
    url = _safe_url(_news_value(item, "url"))
    title = _e(_news_value(item, "title"))
    title_html = f'<a href="{_e(url)}" style="color:{ACCENT};text-decoration:none">{title}</a>' if url else title
    details = _news_value(item, "details", {}) or {}
    extra = ""
    if isinstance(details, dict) and details.get("eligibility"):
        extra = f'<div style="color:{MUTED};font-size:12px">Eligibility: {_e(details["eligibility"])}</div>'
    return (f'<div style="padding:10px 0;border-bottom:1px solid #e5e7eb">'
            f'<div style="font-size:15px;font-weight:600">{title_html}</div>'
            f'<div style="color:{MUTED};font-size:12px;margin-top:2px">{" · ".join(_e(p) for p in _news_meta(item))}</div>'
            f'<div style="font-size:13px;margin-top:4px">{_e(_news_body(item))}</div>{extra}</div>')


def _news_text(item) -> str:
    lines = [f"* {_news_value(item, 'title')}", "  " + " · ".join(_news_meta(item))]
    body = _news_body(item)
    if body:
        lines.append(f"  {body}")
    if _news_value(item, "url"):
        lines.append(f"  {_news_value(item, 'url')}")
    return "\n".join(lines)


STEP_LABELS = {"assessment": "Assessment", "interview": "Interview", "offer": "Offer call",
               "applied": "Next step", "saved": "Next step"}


def _job_link(dashboard_url: str, job_id) -> str:
    """Dashboard page for a job, built from DASHBOARD_URL's origin ("" if unusable)."""
    base = _safe_url(dashboard_url)
    if not base or not job_id:
        return ""
    parts = urlsplit(base)
    return f"{parts.scheme}://{parts.netloc}/jobs/{job_id}"


def _when(value, local_now: datetime) -> str:
    """"Tue 10 Dec, 3:00 PM" in the reader's time zone."""
    if not isinstance(value, datetime):
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    local = value.astimezone(local_now.tzinfo) if local_now.tzinfo else value
    return local.strftime("%a %d %b, %I:%M %p").replace(" 0", " ")


def _title_html(title: str, url: str) -> str:
    text = _e(title or "Untitled role")
    return f'<a href="{_e(url)}" style="color:{ACCENT};text-decoration:none">{text}</a>' if url else text


def _reminder_html(title_html: str, detail: str) -> str:
    return (f'<div style="padding:10px 0;border-bottom:1px solid #e5e7eb">'
            f'<div style="font-size:15px;font-weight:600">{title_html}</div>'
            f'<div style="color:{MUTED};font-size:13px;margin-top:2px">{_e(detail)}</div></div>')


def _upcoming_parts(item, local_now: datetime, dashboard_url: str) -> tuple:
    title = f"{item.get('title') or 'Untitled role'}" + (f" at {item['company_name']}" if item.get("company_name") else "")
    detail = f"{STEP_LABELS.get(item.get('status') or '', 'Next step')}: {_when(item.get('next_step_at'), local_now)}"
    return title, detail, _job_link(dashboard_url, item.get("job_id"))


def _follow_up_parts(item, now: datetime, dashboard_url: str) -> tuple:
    title = f"{item.get('title') or 'Untitled role'}" + (f" at {item['company_name']}" if item.get("company_name") else "")
    applied = item.get("applied_at")
    days = (now - applied).days if isinstance(applied, datetime) and applied.tzinfo else None
    when = f"Applied {days} days ago" if days else "Applied over a week ago"
    detail = f"{when} with no update. A short, polite follow-up email can help."
    return title, detail, _job_link(dashboard_url, item.get("job_id"))


def _section_html(title: str, subtitle: str, body: str) -> str:
    return (f'<h2 style="font-size:18px;margin:28px 0 4px">{_e(title)}</h2>'
            f'<div style="color:{MUTED};font-size:13px;margin-bottom:4px">{_e(subtitle)}</div>{body}')


def build_digest(selection, news_items: list, now: datetime = None, local_now: datetime = None,
                 dashboard_url: str = "", follow_ups: list = None, upcoming: list = None) -> Digest:
    """Render the digest (no I/O). ``selection`` is a DigestSelection.

    ``upcoming`` (interviews in the next days) always shows; ``follow_ups``
    only in the morning digest, so a reminder arrives once a day, not twice.
    """
    now = now or datetime.now(timezone.utc)
    local_now = local_now or datetime.now().astimezone()
    remote, india = list(selection.remote), list(selection.india)
    news = list(news_items or [])
    label = slot_label(local_now)
    upcoming = [u for u in (upcoming or []) if isinstance(u, dict)]
    follow_ups = [f for f in (follow_ups or []) if isinstance(f, dict)] if label == "Morning" else []
    counts = []
    if upcoming:
        counts.append(f"{len(upcoming)} coming up")
    if remote:
        counts.append(f"{len(remote)} remote")
    if india:
        counts.append(f"{len(india)} India")
    if news:
        counts.append(f"{len(news)} news")
    if follow_ups:
        counts.append(f"{len(follow_ups)} to follow up")
    summary = ", ".join(counts) if counts else "nothing new"
    subject = f"JobHunter {label} digest — {summary} ({local_now.strftime('%d %b')})"

    sections_html, sections_text = [], []
    if upcoming:
        parts = [_upcoming_parts(u, local_now, dashboard_url) for u in upcoming]
        sections_html.append(_section_html("Coming up", "Interviews and tests in the next 3 days",
                                           "".join(_reminder_html(_title_html(t, link), d) for t, d, link in parts)))
        sections_text.append("COMING UP\n" + "\n\n".join(f"* {t}\n  {d}" + (f"\n  {link}" if link else "")
                                                         for t, d, link in parts))
    if remote:
        sections_html.append(_section_html("Remote roles", "Work from anywhere in India",
                                           "".join(_job_html(j, now) for j in remote)))
        sections_text.append("REMOTE ROLES\n" + "\n\n".join(_job_text(j, now) for j in remote))
    if india:
        sections_html.append(_section_html("India on-site / hybrid", "Only strong matches",
                                           "".join(_job_html(j, now) for j in india)))
        sections_text.append("INDIA ON-SITE / HYBRID (strong matches)\n" + "\n\n".join(_job_text(j, now) for j in india))
    if news:
        sections_html.append(_section_html("Hiring news", "Company drives and internship programs",
                                           "".join(_news_html(n) for n in news)))
        sections_text.append("HIRING NEWS\n" + "\n\n".join(_news_text(n) for n in news))
    if not sections_html:
        sections_html.append(f'<p style="color:{MUTED}">No new matches this time. The next run will check again.</p>')
        sections_text.append("No new matches this time.")
    if follow_ups:
        parts = [_follow_up_parts(f, now, dashboard_url) for f in follow_ups]
        sections_html.append(_section_html("Follow up", "Applications with no update for a week",
                                           "".join(_reminder_html(_title_html(t, link), d) for t, d, link in parts)))
        sections_text.append("FOLLOW UP\n" + "\n\n".join(f"* {t}\n  {d}" + (f"\n  {link}" if link else "")
                                                         for t, d, link in parts))

    footer_bits = []
    if any("adzuna" in [s.lower() for s in j.source_names] for j in remote + india):
        site = adzuna_config.attribution_url()
        footer_bits.append(f'Some jobs by <a href="{_e(site)}" style="color:{ACCENT}">Adzuna</a>.')
    dashboard = _safe_url(dashboard_url)
    if dashboard:
        footer_bits.append(f'<a href="{_e(dashboard)}" style="color:{ACCENT}">Open your dashboard</a>.')
    footer_bits.append(f"Sent by AI-JobHunter at {_e(local_now.strftime('%d %b %Y, %I:%M %p'))}.")

    html_doc = (
        '<!DOCTYPE html><html><body style="margin:0;background:#f9fafb">'
        '<div style="max-width:640px;margin:0 auto;padding:24px;background:#ffffff;'
        'font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">'
        f'<div style="font-size:13px;color:{MUTED}">AI-JobHunter · {_e(label)} digest</div>'
        f'<h1 style="font-size:22px;margin:4px 0 0">{_e(summary.capitalize())}</h1>'
        + "".join(sections_html)
        + f'<p style="color:{MUTED};font-size:12px;margin-top:28px">{" ".join(footer_bits)}</p>'
        '</div></body></html>'
    )
    text_footer = "Sent by AI-JobHunter."
    if dashboard:
        text_footer += f" Dashboard: {dashboard}"
    if any("adzuna" in [s.lower() for s in j.source_names] for j in remote + india):
        text_footer += f" Some jobs by Adzuna ({adzuna_config.attribution_url()})."
    text = f"AI-JobHunter {label} digest — {summary}\n\n" + "\n\n".join(sections_text) + f"\n\n{text_footer}\n"
    return Digest(subject=subject, text=text, html=html_doc,
                  job_count=len(remote) + len(india), news_count=len(news),
                  follow_up_count=len(follow_ups), upcoming_count=len(upcoming))
