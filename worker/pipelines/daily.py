"""Daily run: discover -> India/remote filter -> save -> AI -> news -> email.

This is what the morning/evening scheduled task executes::

    python -m worker.main --daily            # dry run: no writes, no AI, no email
    python -m worker.main --daily --live     # the real thing

Steps (each isolated — one failure never stops the rest):

1. Direct sources (Google Jobs, Adzuna, Himalayas, Jobicy, configured ATS
   boards; never the mock) -> normalize -> dedupe.
2. Geography filter: foreign-only roles dropped before anything is saved.
3. Save (live + PERSIST_DISCOVERY=true + DATABASE_URL).
4. Tavily discovery -> ATS boards + LinkedIn/Indeed/Internshala leads, same
   filter (only when SEARCH_PROVIDER=tavily; existing ingestion gates).
5. Gemini intelligence for new jobs (live + AI_ENABLED; capped per run).
6. Hiring news: Tavily news -> screen -> dedupe vs stored -> Gemini summary.
7. Pick email content (remote-first policy, see notifications/selection.py),
   write an HTML preview, send (live + EMAIL_ENABLED), then mark jobs/news
   as sent so nothing is emailed twice.

Dry runs still call the search APIs (that is what they preview) but never
write, never call Gemini, and never send email.
"""

import logging
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from worker.news import config as news_config
from worker.notifications.digest import build_digest
from worker.notifications.selection import DigestSettings, rows_from_normalized, select_digest_jobs
from worker.processors.filter.geography import filter_for_target_country, keep_target_country

logger = logging.getLogger("ai-jobhunter.daily")

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_PREVIEW_PATH = os.path.join(REPO_ROOT, "automation", "logs", "digest-latest.html")


def _flag(name: str) -> bool:
    return str(os.environ.get(name, "")).strip().lower() in ("1", "true", "yes", "on")


def _int_env(name: str, default: int, low: int, high: int) -> int:
    try:
        return max(low, min(high, int(str(os.environ.get(name, default)).strip())))
    except ValueError:
        return default


@dataclass
class DailyResult:
    live: bool = False
    started_at: Optional[datetime] = None
    source_stats: list = field(default_factory=list)  # dicts: name, status, found, notes
    discovered: int = 0
    unique: int = 0
    geo_dropped: int = 0
    kept: int = 0
    persist_note: str = ""
    persisted: dict = field(default_factory=dict)
    tavily_note: str = ""
    tavily: dict = field(default_factory=dict)
    intelligence_note: str = ""
    intelligence: dict = field(default_factory=dict)
    news: dict = field(default_factory=dict)
    news_note: str = ""
    digest_jobs: int = 0
    digest_news: int = 0
    digest_follow_ups: int = 0
    digest_upcoming: int = 0
    skipped: dict = field(default_factory=dict)
    email_status: str = ""
    preview_path: str = ""
    notes: list = field(default_factory=list)
    failed: bool = False
    failure: str = ""


class DailyDeps:
    """Injectable collaborators (tests replace these; defaults are real)."""

    # A live run that finds the database unreachable checks again this many
    # times, this many seconds apart (the laptop may have just woken up and
    # Wi-Fi is not back yet). About five minutes in total.
    db_wait_attempts = 5
    db_wait_seconds = 60

    def __init__(self) -> None:
        self.clock = lambda: datetime.now(timezone.utc)
        self.sleep = time.sleep

    # -- discovery -------------------------------------------------------------
    def sources(self) -> list:
        from worker.sources import registry

        return [s for s in registry.get_all_sources() if s.source_name != "mock"]

    def db_configured(self) -> bool:
        from worker.db import client

        return client.is_configured()

    def db_reachable(self) -> bool:
        from worker.db import client

        if client.check_connection() == "connected":
            return True
        client.reset_pool()  # the next check starts from a fresh connection
        return False

    def persist_enabled(self) -> bool:
        return _flag("PERSIST_DISCOVERY")

    def persist(self, jobs: list):
        from worker.db.job_repository import persist_discovery_result
        from worker.models.job import DiscoveryResult

        return persist_discovery_result(DiscoveryResult(jobs=list(jobs), unique_count=len(jobs)))

    def tavily_ready(self) -> bool:
        from worker.search import config as search_config

        return search_config.get_provider_name() == "tavily" and search_config.has_tavily_key()

    def run_ingestion(self, **kwargs):
        from worker.pipelines.ingestion_pipeline import run_ingestion

        return run_ingestion(**kwargs)

    # -- intelligence ------------------------------------------------------------
    def run_intelligence(self, **kwargs):
        from worker.pipelines.intelligence_pipeline import run_intelligence

        return run_intelligence(**kwargs)

    def ai_provider(self):
        """Gemini when AI_ENABLED + key, else None."""
        from ai.providers.gemini import GeminiProvider
        from worker.processors.intelligence import config as ai_config

        if not ai_config.is_ai_enabled():
            return None
        provider = GeminiProvider(timeout=ai_config.request_timeout())
        return provider if provider.is_configured() else None

    # -- profile + digest -------------------------------------------------------
    def load_candidate(self):
        from worker.db import profile_repository

        return profile_repository.load_candidate()

    def load_digest_rows(self, profile_id: str, lookback_days: int) -> list:
        from worker.db import notification_repository

        return notification_repository.load_digest_candidates(profile_id, lookback_days)

    def load_reminders(self, profile_id: str) -> dict:
        """Follow-ups and upcoming interviews from the tracker (read-only)."""
        from worker.db import notification_repository as repo

        days = _int_env("NOTIFY_FOLLOW_UP_DAYS", 7, 0, 60)
        reminders = {"follow_ups": repo.load_follow_ups(profile_id, days) if days else [], "upcoming": []}
        if repo.has_next_step_column():
            reminders["upcoming"] = repo.load_upcoming_steps(profile_id)
        return reminders

    def record_alerts(self, profile_id: str, jobs: list) -> int:
        from worker.db import notification_repository

        return notification_repository.record_job_alerts(profile_id, jobs)

    # -- news --------------------------------------------------------------------
    def news_provider(self):
        from worker.search import config as search_config
        from worker.search.tavily import TavilySearchProvider

        if not search_config.has_tavily_key():
            return None
        return TavilySearchProvider(topic="news", time_range=news_config.get_time_range(),
                                    search_depth="basic")

    @property
    def news_repo(self):
        from worker.db import news_repository

        return news_repository

    # -- email -------------------------------------------------------------------
    def mail_settings(self):
        from worker.notifications.mailer import MailSettings

        return MailSettings.from_env()

    def send_email(self, settings, subject: str, text: str, html: str) -> None:
        from worker.notifications.mailer import send_email

        send_email(settings, subject, text, html)


def _write_preview(path: str, html_doc: str) -> str:
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(html_doc)
        return path
    except OSError as exc:
        logger.warning("preview not written: %s", type(exc).__name__)
        return ""


def _discover(result: DailyResult, deps: DailyDeps) -> list:
    from worker.pipelines.discovery_pipeline import run_discovery

    sources = deps.sources()
    discovery = run_discovery(sources, limit_per_source=100)
    by_name = {s.source_name: s for s in sources}
    for stats in discovery.source_stats:
        source = by_name.get(stats.name)
        notes = list(getattr(source, "last_errors", []) or [])
        health = source.health_check() if source is not None else None
        status = stats.status
        if status == "ok" and health is not None and not health.ok:
            status = "idle"
        result.source_stats.append({"name": stats.name, "status": status, "found": stats.discovered,
                                    "notes": notes[:3] or ([health.message] if status == "idle" and health else [])})
    result.discovered = discovery.discovered_count
    result.unique = discovery.unique_count
    geo = filter_for_target_country(discovery.jobs)
    result.geo_dropped = len(geo.dropped)
    result.kept = len(geo.kept)
    return geo.kept


def _persist(result: DailyResult, deps: DailyDeps, jobs: list, can_write: bool,
             db_ok: bool = True) -> None:
    if not can_write:
        if not result.live:
            result.persist_note = "dry run — nothing saved"
        elif not deps.db_configured():
            result.persist_note = "not saved (DATABASE_URL is not set)"
        elif not db_ok:
            result.persist_note = "not saved (database unreachable)"
        else:
            result.persist_note = "not saved (PERSIST_DISCOVERY is not true)"
        return
    try:
        outcome = deps.persist(jobs)
        result.persisted = outcome.summary()
        result.persist_note = "saved"
        result.notes.extend(outcome.errors[:5])
    except Exception as exc:
        result.persist_note = f"save failed: {type(exc).__name__}"


def _tavily(result: DailyResult, deps: DailyDeps, db_ok: bool = True) -> list:
    """Run Tavily discovery; returns its India/remote jobs (for no-DB previews)."""
    if not deps.tavily_ready():
        result.tavily_note = "skipped (SEARCH_PROVIDER is not tavily or TAVILY_API_KEY missing)"
        return []
    try:
        outcome = deps.run_ingestion(persist_requested=result.live and db_ok, job_filter=keep_target_country)
    except Exception as exc:
        result.tavily_note = f"failed: {type(exc).__name__}"
        return []
    result.tavily = outcome.summary()
    result.tavily["filtered_out"] = getattr(outcome, "filtered_out", 0)
    result.tavily_note = "saved" if outcome.writes_performed else f"not saved ({outcome.gate_details})"
    return list(getattr(outcome, "jobs", None) or [])


def _intelligence(result: DailyResult, deps: DailyDeps, db_ok: bool) -> None:
    if not db_ok:
        result.intelligence_note = "skipped (no database)"
        return
    try:
        outcome = deps.run_intelligence(job_limit=80, dry_run=not result.live)
    except Exception as exc:
        result.intelligence_note = f"failed: {type(exc).__name__}"
        return
    result.intelligence = outcome.summary() if hasattr(outcome, "summary") else {}
    errors = list(getattr(outcome, "errors", []) or [])
    result.intelligence_note = errors[0] if errors and not getattr(outcome, "jobs_received", 0) else "ok"


def _news(result: DailyResult, deps: DailyDeps, db_ok: bool) -> list:
    """Returns the news items for this email (NewsItems or stored dicts)."""
    from worker.news.collector import collect_news
    from worker.news.summarizer import summarize_items

    if not news_config.is_enabled():
        result.news_note = "disabled (NEWS_ENABLED is not true)"
        return []
    provider = deps.news_provider()
    if provider is None:
        result.news_note = "skipped (TAVILY_API_KEY missing)"
        return []
    collection = collect_news(provider, now=deps.clock())
    result.news = {"queries": collection.queries, "found": collection.results_found,
                   "screened_out": collection.screened_out, "blocked": collection.blocked,
                   "candidates": len(collection.items)}
    result.notes.extend(collection.errors[:3])
    items = collection.items

    repo = deps.news_repo
    table_ok = False
    if db_ok:
        try:
            table_ok = repo.table_exists()
        except Exception as exc:
            result.notes.append(f"news table check failed: {type(exc).__name__}")
    if table_ok:
        try:
            known = repo.existing_urls([i.url for i in items])
            items = [i for i in items if i.url not in known]
        except Exception as exc:
            result.notes.append(f"news dedupe failed: {type(exc).__name__}")
    result.news["new"] = len(items)

    if result.live:
        ai = deps.ai_provider()
        if ai is not None and items:
            summary = summarize_items(items, ai, news_config.get_ai_max_items())
            items = summary.kept
            result.news.update(ai_analyzed=summary.analyzed, ai_rejected=summary.rejected,
                               ai_held=summary.held)
            result.notes.extend(summary.errors[:2])

    if not result.live:
        result.news_note = "dry run — preview only"
        return items[: news_config.get_max_items()]
    if not table_ok:
        result.news_note = ("not emailed: database unreachable, so news could not be de-duplicated"
                            if not db_ok else
                            "not emailed: apply supabase/migrations/002_hiring_news.sql "
                            "so news can be de-duplicated between runs")
        return []
    try:
        result.news["stored"] = repo.insert_items(items)
        pending = repo.load_pending(news_config.get_lookback_days(), news_config.get_max_items())
    except Exception as exc:
        result.news_note = f"news storage failed: {type(exc).__name__}"
        return []
    result.news_note = "ok"
    return pending


def _wait_total(deps: DailyDeps) -> int:
    return max(0, deps.db_wait_attempts - 1) * deps.db_wait_seconds


def _wait_for_database(result: DailyResult, deps: DailyDeps) -> bool:
    """Probe the database; a live run retries for a few minutes first.

    Dry runs are started by hand, so they probe once instead of making you wait.
    """
    attempts = max(1, deps.db_wait_attempts) if result.live else 1
    for attempt in range(attempts):
        if deps.db_reachable():
            if attempt:
                result.notes.append(f"database reachable after waiting {attempt * deps.db_wait_seconds}s")
            return True
        if attempt < attempts - 1:
            logger.warning("database unreachable (check %d of %d), retrying in %ss",
                           attempt + 1, attempts, deps.db_wait_seconds)
            deps.sleep(deps.db_wait_seconds)
    return False


def run_daily(live: bool = False, send_email: bool = True, include_news: bool = True,
              preview_path: str = DEFAULT_PREVIEW_PATH, deps: DailyDeps = None) -> DailyResult:
    deps = deps or DailyDeps()
    now = deps.clock()
    result = DailyResult(live=bool(live), started_at=now)
    db_ok = deps.db_configured()
    if db_ok and not _wait_for_database(result, deps):
        db_ok = False
        if result.live:
            # Stop before searching: nothing could be saved, scored or marked
            # as sent, so an email now would repeat later and waste credits.
            # The next run finds the same jobs (they are still new to the DB).
            result.failed = True
            result.failure = ("database unreachable after waiting about "
                              f"{_wait_total(deps) // 60} minutes (no internet, or the Supabase "
                              "project is paused); nothing searched, saved or emailed — "
                              "the next run will pick these jobs up")
            result.email_status = "not sent (database unreachable)"
            return result
        result.notes.append("database unreachable — nothing saved, scored or marked as sent; "
                            "check DATABASE_URL and that the Supabase project is not paused")
    can_write = result.live and db_ok and deps.persist_enabled()

    kept = _discover(result, deps)
    _persist(result, deps, kept, can_write, db_ok)
    tavily_jobs = _tavily(result, deps, db_ok)
    _intelligence(result, deps, db_ok)

    # -- candidate profile + digest rows
    candidate, rows, profile_id = {}, [], ""
    if db_ok:
        try:
            candidate = deps.load_candidate() or {}
            profile_id = str(candidate.get("profile_id") or "")
        except Exception as exc:
            result.notes.append(f"profile load failed: {type(exc).__name__}")
    settings = DigestSettings.from_env()
    if result.live and can_write and profile_id:
        try:
            rows = deps.load_digest_rows(profile_id, settings.lookback_days)
        except Exception as exc:
            result.notes.append(f"digest query failed: {type(exc).__name__}; using this run's jobs")
            rows = rows_from_normalized(kept + tavily_jobs)
    else:
        if result.live and not profile_id:
            result.notes.append("no profile in the database — jobs cannot be marked as sent; "
                                "create one on the dashboard /profile page")
        rows = rows_from_normalized(kept + tavily_jobs)
    selection = select_digest_jobs(rows, candidate, now, settings)
    result.skipped = dict(selection.skipped)

    news_items = []
    if include_news:
        try:
            news_items = _news(result, deps, db_ok)
        except Exception as exc:
            result.news_note = f"news failed: {type(exc).__name__}"
    else:
        result.news_note = "skipped (--no-news)"

    reminders = {}
    if db_ok and profile_id:
        try:
            reminders = deps.load_reminders(profile_id) or {}
        except Exception as exc:
            result.notes.append(f"tracker reminders skipped: {type(exc).__name__}")

    digest = build_digest(selection, news_items, now=now,
                          dashboard_url=os.environ.get("DASHBOARD_URL", "http://localhost:3000/jobs"),
                          follow_ups=reminders.get("follow_ups"), upcoming=reminders.get("upcoming"))
    result.digest_jobs, result.digest_news = digest.job_count, digest.news_count
    result.digest_follow_ups, result.digest_upcoming = digest.follow_up_count, digest.upcoming_count
    result.preview_path = _write_preview(preview_path, digest.html) if preview_path else ""

    # -- email
    if not result.live:
        result.email_status = "dry run — not sent (open the preview file to see it)"
        return result
    if not send_email:
        result.email_status = "not sent (--no-email)"
        return result
    if digest.empty and not _flag("EMAIL_SEND_EMPTY"):
        result.email_status = "not sent (nothing new)"
        return result
    mail = deps.mail_settings()
    if not mail.ready():
        missing = mail.missing()
        result.email_status = ("not sent (EMAIL_ENABLED is not true)" if not mail.enabled
                               else "not sent (missing " + ", ".join(missing) + ")")
        return result
    try:
        deps.send_email(mail, digest.subject, digest.text, digest.html)
    except Exception as exc:
        result.email_status = f"send failed: {exc}"
        result.failed = True
        result.failure = "the email could not be sent; jobs stay unsent and go out with the next run"
        return result
    result.email_status = f"sent to {len(mail.recipients)} recipient(s)"
    if profile_id and can_write:
        try:
            deps.record_alerts(profile_id, selection.jobs)
        except Exception as exc:
            result.notes.append(f"could not mark jobs as sent: {type(exc).__name__}")
    news_ids = [n.get("id") for n in news_items if isinstance(n, dict) and n.get("id")]
    if news_ids:
        try:
            deps.news_repo.mark_notified(news_ids)
        except Exception as exc:
            result.notes.append(f"could not mark news as sent: {type(exc).__name__}")
    return result
