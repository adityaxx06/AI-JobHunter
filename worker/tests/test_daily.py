"""Daily run building blocks + orchestration. Fully offline (fakes only)."""

import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from worker.main import _parse_daily_args
from worker.models.job import DiscoveredJob
from worker.models.search import SearchResult
from worker.news.collector import build_queries, collect_news, is_hiring_news, title_key
from worker.news.summarizer import summarize_items, validate_summary
from worker.notifications.digest import build_digest
from worker.notifications.mailer import MailError, MailSettings, send_email
from worker.notifications.selection import DigestSettings, rows_from_normalized, select_digest_jobs
from worker.pipelines import daily
from worker.processors.filter.geography import filter_for_target_country, india_verdict
from worker.processors.intelligence.prefilter import prefilter_job
from worker.processors.ranking.eligibility import check_geography
from worker.processors.normalizer.job_normalizer import normalize_job
from worker.search.tavily import TavilySearchProvider
from worker.utils.env_file import load_env_file, parse_env_text
from worker.utils.rotation import select_rotating

NOW = datetime(2026, 12, 3, 2, 30, tzinfo=timezone.utc)  # 08:00 IST
CANDIDATE = {"profile_id": "p1", "skills": ["Python", "React"], "locations": ["Bangalore"], "remote_ok": True}


def _job(title="Python Developer Intern", location="Remote", remote=True, **kw):
    base = dict(title=title, company_name="Acme", location=location, is_remote=remote,
                description="Fresher role building Python APIs. " * 10,
                apply_url=f"https://jobs.example.com/{abs(hash((title, location)))}",
                source_type="job_board", source_name="google_jobs", posted_at=NOW - timedelta(days=1),
                raw_data={"via": "LinkedIn"})
    base.update(kw)
    return normalize_job(DiscoveredJob(**base))


# -- small utilities ----------------------------------------------------------------

def test_env_parser_and_loader_never_override(tmp_path):
    parsed = parse_env_text('# c\nA=1\nexport B="two"\nC=\'3\'\nbad key=x\nD=\n')
    assert parsed == {"A": "1", "B": "two", "C": "3", "D": ""}
    path = tmp_path / ".env"
    path.write_text("A=from_file\nE=5\n", encoding="utf-8")
    env = {"A": "explicit"}
    assert load_env_file(str(path), env) == 1
    assert env == {"A": "explicit", "E": "5"}
    assert load_env_file(str(tmp_path / "missing.env"), {}) == 0


def test_rotation_covers_all_items_and_is_stable_within_slot():
    items = list("abcdefg")
    picked = set()
    for slot in range(4):
        picked.update(select_rotating(items, 2, NOW + timedelta(hours=12 * slot)))
    assert picked == set(items)
    assert select_rotating(items, 2, NOW) == select_rotating(items, 2, NOW + timedelta(minutes=30))
    assert select_rotating(items, 10, NOW) == items and select_rotating([], 3, NOW) == []


def test_tavily_topic_is_sent_only_when_set():
    bodies = []

    def opener(url, timeout, *, body, headers):
        bodies.append(json.loads(body))
        return SimpleNamespace(status=200, headers={}, read=lambda *a: b'{"results": []}')

    TavilySearchProvider(api_key="k", opener=opener).search("q")
    TavilySearchProvider(api_key="k", opener=opener, topic="news", time_range="week").search("q")
    assert "topic" not in bodies[0]
    assert bodies[1]["topic"] == "news" and bodies[1]["time_range"] == "week"


def test_parse_daily_args():
    assert _parse_daily_args(["--daily"]) == {"live": False, "send_email": True, "include_news": True, "preview": None}
    opts = _parse_daily_args(["--daily", "--live", "--no-news", "--no-email", "--preview=x.html"])
    assert opts == {"live": True, "send_email": False, "include_news": False, "preview": "x.html"}


# -- geography filter --------------------------------------------------------------------

def test_geo_filter_drops_foreign_only_keeps_india_remote_and_unknown():
    jobs = [_job(location="Bengaluru, India", remote=False), _job(location="Remote - US"),
            _job(location="London, UK", remote=False), _job(location="Remote"),
            _job(location="", remote=False), _job(location="Anywhere")]
    result = filter_for_target_country(jobs)
    kept = [j.original.location for j in result.kept]
    assert kept == ["Bengaluru, India", "Remote", "", "Anywhere"]
    assert len(result.dropped) == 2


def test_india_verdict_drops_named_foreign_regions_the_shared_lexicon_misses():
    # Seen live on remote boards: unverified by the shared rule, foreign in fact.
    for location in ("EMEA", "Brazil", "Ireland", "LATAM", "Hong Kong", "Southeast Asia"):
        assert india_verdict(location, True, "India")[0] == "excluded", location


def test_india_verdict_keeps_india_places_unnamed_remote_and_apac():
    assert india_verdict("Raipur, Chhattisgarh", False, "India")[0] == "eligible"
    assert india_verdict("Tamil Nadu", False, "India")[0] == "eligible"
    assert india_verdict("Bengaluru, India", False, "India")[0] == "eligible"
    for location in ("Remote", "Work from home", "", "APAC", "Asia"):
        assert india_verdict(location, True, "India")[0] != "excluded", location


def test_india_verdict_leaves_other_target_countries_to_the_shared_rule():
    assert india_verdict("EMEA", True, "Germany") == check_geography("EMEA", True, "Germany")


# -- digest selection (remote-first policy) -----------------------------------------------

def _rows(*jobs):
    return rows_from_normalized(list(jobs))


def test_selection_remote_first_and_stricter_onsite():
    settings = DigestSettings(min_score_remote=60, min_score_onsite=70)
    rows = _rows(_job("Python Developer Intern", "Remote", True),
                 _job("Backend Developer Intern", "Pune, India", False),
                 _job("Python Developer Intern", "Bangalore, India", False))
    rows[1]["description"] = "Backend role."  # no skill overlap, no preferred city -> 60
    rows[2]["description"] = "Python and React APIs."  # 2 skills + preferred city -> 71
    selection = select_digest_jobs(rows, CANDIDATE, NOW, settings)
    assert [j.location for j in selection.remote] == ["Remote"]
    assert [j.location for j in selection.india] == ["Bangalore, India"]
    assert selection.skipped.get("below score threshold") == 1


def test_selection_rejects_foreign_senior_stale_avoid_and_onsite_abroad():
    rows = _rows(_job(location="Remote - US"),
                 _job(title="Senior Python Developer"),
                 _job(posted_at=NOW - timedelta(days=30)),
                 _job(title="Python Developer Intern", location="APAC", remote=False))  # on-site, India not confirmed
    ai_row = _rows(_job(title="Java Developer Intern"))[0]
    ai_row.update(match_score=95, trust_score=90, recommendation="AVOID")
    selection = select_digest_jobs(rows + [ai_row], CANDIDATE, NOW, DigestSettings())
    assert selection.jobs == []
    assert selection.skipped == {"outside India": 1, "role/seniority mismatch": 1, "older than max age": 1,
                                 "on-site outside India": 1, "AI advised avoid": 1}


def test_selection_prefers_ai_scores_and_caps():
    rows = []
    for index in range(5):
        row = _rows(_job(title=f"Python Developer Intern {index}"))[0]
        row.update(job_id=f"j{index}", match_score=70 + index, trust_score=80, recommendation="APPLY",
                   reason="Good Python fit")
        rows.append(row)
    selection = select_digest_jobs(rows, CANDIDATE, NOW, DigestSettings(max_remote=3))
    assert [j.score for j in selection.remote] == [74, 73, 72]
    assert all(j.score_source == "ai" for j in selection.remote)
    assert selection.skipped["over email cap"] == 2


# -- digest rendering ------------------------------------------------------------------------

def test_digest_escapes_and_credits_adzuna():
    rows = _rows(_job(title="Python Developer Intern <script>", source_name="adzuna",
                      raw_data={"via": "Adzuna"}))
    selection = select_digest_jobs(rows, CANDIDATE, NOW, DigestSettings())
    news = [{"id": "n1", "title": "TCS opens internship applications", "url": "https://news.example/tcs",
             "summary": "Applications open for 2027 graduates.", "opportunity_type": "internship",
             "company_name": "TCS", "details": {"deadline": "15 Dec", "location_scope": "India"},
             "source_domain": "news.example"}]
    local = datetime(2026, 12, 3, 8, 0).astimezone()
    digest = build_digest(selection, news, now=NOW, local_now=local, dashboard_url="http://localhost:3000/jobs")
    assert "<script>" not in digest.html and "&lt;script&gt;" in digest.html
    assert "adzuna.in" in digest.html and "Adzuna" in digest.text
    assert "Hiring news" in digest.html and "deadline 15 Dec" in digest.html
    assert digest.subject.startswith("JobHunter Morning digest — 1 remote, 1 news")
    assert digest.job_count == 1 and digest.news_count == 1 and not digest.empty


def test_digest_empty():
    digest = build_digest(select_digest_jobs([], {}, NOW), [], now=NOW,
                          local_now=datetime(2026, 12, 3, 19, 0).astimezone())
    assert digest.empty and "Evening" in digest.subject and "nothing new" in digest.subject


# -- mailer -------------------------------------------------------------------------------------

class FakeSMTP:
    instances = []

    def __init__(self, settings):
        self.logged_in = None
        self.sent = []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def login(self, user, password):
        self.logged_in = (user, password)

    def send_message(self, message):
        self.sent.append(message)


def test_mail_settings_from_env_and_send():
    env = {"EMAIL_ENABLED": "true", "SMTP_USERNAME": "me@gmail.com", "SMTP_PASSWORD": "abcd efgh ijkl mnop",
           "EMAIL_TO": "me@gmail.com; other@example.com"}
    settings = MailSettings.from_env(env)
    assert settings.ready() and settings.password == "abcdefghijklmnop"
    assert settings.recipients == ["me@gmail.com", "other@example.com"]
    send_email(settings, "Subject", "text body", "<p>html</p>", smtp_factory=FakeSMTP)
    smtp = FakeSMTP.instances[-1]
    assert smtp.logged_in == ("me@gmail.com", "abcdefghijklmnop")
    message = smtp.sent[0]
    assert message["Subject"] == "Subject" and message["To"] == "me@gmail.com, other@example.com"
    assert message.is_multipart()


def test_mail_refuses_when_disabled_or_incomplete():
    with pytest.raises(MailError, match="disabled"):
        send_email(MailSettings.from_env({}), "s", "t")
    settings = MailSettings.from_env({"EMAIL_ENABLED": "true", "SMTP_USERNAME": "me@gmail.com"})
    with pytest.raises(MailError) as info:
        send_email(settings, "s", "t")
    assert "SMTP_PASSWORD" in str(info.value) and "EMAIL_TO" in str(info.value)


# -- hiring news ----------------------------------------------------------------------------------

@pytest.mark.parametrize("title,snippet,expected", [
    ("TCS opens internship applications for 2027 batch", "", True),
    ("Infosys announces off-campus drive for freshers", "", True),
    ("Wipro Q3 results: profit rises", "company is hiring", False),
    ("Tech firm layoffs hit 2,000 employees", "freshers affected", False),
    ("International trade summit concludes", "leaders met", False),  # 'intern' inside 'international'
    ("Google expands Bengaluru campus", "the company will recruit 500 engineers", True),
])
def test_news_screen(title, snippet, expected):
    assert is_hiring_news(title, snippet) is expected


def test_news_collection_rotates_screens_and_dedupes():
    class Provider:
        def __init__(self):
            self.queries = []

        def search(self, query, max_results=10):
            self.queries.append(query)
            if query == "boom":
                raise RuntimeError("down")
            return [
                SearchResult(title="Zoho hiring freshers for 2027", url="https://a.example/zoho?utm_source=x",
                             snippet="", raw_data={"published_date": "Tue, 01 Dec 2026 10:00:00 GMT"}),
                SearchResult(title="Zoho hiring freshers for 2027", url="https://b.example/zoho-copy", snippet=""),
                SearchResult(title="Zoho stock jumps", url="https://c.example/stock", snippet="hiring"),
            ]

    provider = Provider()
    outcome = collect_news(provider, queries=["boom", "zoho"], per_run=2, now=NOW)
    assert len(outcome.items) == 1 and outcome.duplicates == 1 and outcome.screened_out == 1
    item = outcome.items[0]
    assert item.url == "https://a.example/zoho" and item.source_domain == "a.example"
    assert item.published_at == datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    assert len(outcome.errors) == 1
    assert title_key("Zoho hiring, freshers!") == "zoho hiring freshers"


def test_build_queries_includes_generic_and_companies():
    queries = build_queries(companies=["TCS"], extra=["custom query"])
    assert "custom query" in queries and "TCS hiring freshers internship" in queries


def test_news_summary_validation_and_filtering():
    assert validate_summary({"relevant": True, "opportunity_type": "weird", "roles": ["SDE", ""],
                             "location_scope": "Mars"})["opportunity_type"] == "other"
    with pytest.raises(ValueError):
        validate_summary({"relevant": "yes"})

    replies = iter([
        json.dumps({"relevant": True, "company": "TCS", "opportunity_type": "internship", "roles": ["SDE Intern"],
                    "eligibility": "2027 batch", "deadline": "", "location_scope": "India", "summary": "Open now."}),
        json.dumps({"relevant": False}),
        "not json",
    ])
    provider = SimpleNamespace(generate=lambda request: SimpleNamespace(text=next(replies)))
    items = [SimpleNamespace(title=f"t{i}", snippet="", source_domain="", published_at=None, ai_checked=False,
                             company_name="", opportunity_type="", summary="", details={}) for i in range(4)]
    outcome = summarize_items(items, provider, max_items=3)
    assert outcome.analyzed == 3 and outcome.rejected == 1 and outcome.failed == 1
    assert len(outcome.kept) == 1 and outcome.held == 2  # only checked news is sent; failed + over-cap wait
    assert "held" in outcome.errors[0]
    assert outcome.kept[0].company_name == "TCS" and outcome.kept[0].details["eligibility"] == "2027 batch"


# -- ingestion hook --------------------------------------------------------------------------------

def test_ingestion_job_filter_hook():
    from worker.pipelines.ingestion_pipeline import run_ingestion
    from worker.search.mock_provider import MockSearchProvider

    baseline = run_ingestion(provider=MockSearchProvider(), max_queries=2, source_factory=lambda t, i: SimpleNamespace(
        discover_jobs=lambda limit: [DiscoveredJob(title="Python Developer Intern", company_name="X",
                                                   location="London, UK", apply_url=f"https://x.example/{i}",
                                                   source_type=t, source_name=t)], last_errors=[]))
    filtered = run_ingestion(provider=MockSearchProvider(), max_queries=2, job_filter=lambda jobs: [],
                             source_factory=lambda t, i: SimpleNamespace(
        discover_jobs=lambda limit: [DiscoveredJob(title="Python Developer Intern", company_name="X",
                                                   location="London, UK", apply_url=f"https://x.example/{i}",
                                                   source_type=t, source_name=t)], last_errors=[]))
    assert filtered.unique_jobs == 0 and filtered.filtered_out == baseline.unique_jobs


# -- orchestration ------------------------------------------------------------------------------------

class FakeSource:
    source_name = "google_jobs"
    source_type = "job_board"

    def __init__(self, jobs):
        self.jobs = jobs
        self.last_errors = []

    def discover_jobs(self, query="", location="", limit=50):
        return [getattr(job, "original", job) for job in self.jobs]

    def health_check(self):
        return SimpleNamespace(ok=True, message="ready")


class FakeNewsRepo:
    def __init__(self, exists=True):
        self.exists = exists
        self.inserted = []
        self.marked = []

    def table_exists(self):
        return self.exists

    def existing_urls(self, urls):
        return {u for u in urls if "old" in u}

    def insert_items(self, items):
        self.inserted.extend(items)
        return len(items)

    def load_pending(self, lookback, limit):
        return [{"id": f"n{i}", "title": item.title, "url": item.url} for i, item in enumerate(self.inserted)]

    def mark_notified(self, ids):
        self.marked.extend(ids)
        return len(ids)


class FakeDeps(daily.DailyDeps):
    def __init__(self, jobs, db=True, persist=True, news_exists=True, mail_ready=True):
        super().__init__()
        self.clock = lambda: NOW
        self._jobs = jobs
        self._db = db
        self._persist = persist
        self.saved = []
        self.sent = []
        self.alerts = []
        self.repo = FakeNewsRepo(news_exists)
        self.mail_ready = mail_ready
        self.ingestion_kwargs = None
        self.waits = []
        self.sleep = self.waits.append
        self.sources_called = 0
        self.reminders = {}
        self.reminders_asked = 0

    def sources(self):
        self.sources_called += 1
        return [FakeSource(self._jobs)]

    def db_configured(self):
        return self._db

    def db_reachable(self):
        return self._db

    def persist_enabled(self):
        return self._persist

    def persist(self, jobs):
        self.saved.extend(jobs)
        return SimpleNamespace(summary=lambda: {"inserted": len(jobs)}, errors=[])

    def tavily_ready(self):
        return True

    def run_ingestion(self, **kwargs):
        self.ingestion_kwargs = kwargs
        return SimpleNamespace(summary=lambda: {"queries_executed": 1, "unique_jobs": 0},
                               filtered_out=0, writes_performed=False, gate_details="dry run")

    def run_intelligence(self, **kwargs):
        return SimpleNamespace(summary=lambda: {"analyzed": 0}, errors=[], jobs_received=1)

    def ai_provider(self):
        return None

    def load_candidate(self):
        return dict(CANDIDATE)

    def load_digest_rows(self, profile_id, lookback_days):
        rows = rows_from_normalized(self.saved)
        for index, row in enumerate(rows):
            row["job_id"] = f"job-{index}"
        return rows

    def record_alerts(self, profile_id, jobs):
        self.alerts.extend(j.job_id for j in jobs)
        return len(jobs)

    def load_reminders(self, profile_id):
        self.reminders_asked += 1
        if isinstance(self.reminders, Exception):
            raise self.reminders
        return self.reminders

    def news_provider(self):
        return SimpleNamespace(search=lambda q, max_results=10: [
            SearchResult(title="Infosys hiring freshers", url="https://n.example/infy"),
            SearchResult(title="TCS internship program opens", url="https://n.example/old-tcs")])

    @property
    def news_repo(self):
        return self.repo

    def mail_settings(self):
        settings = MailSettings(enabled=True, username="u", password="p", sender="u", recipients=["me@x.com"])
        if not self.mail_ready:
            settings.enabled = False
        return settings

    def send_email(self, settings, subject, text, html):
        self.sent.append(subject)


@pytest.fixture
def news_on(monkeypatch):
    monkeypatch.setenv("NEWS_ENABLED", "true")


def _found_jobs():
    return [_job("Python Developer Intern", "Remote"), _job("React Developer Intern", "Remote - US")]


def test_daily_dry_run_writes_nothing_and_sends_nothing(tmp_path, news_on):
    deps = FakeDeps(_found_jobs())
    result = daily.run_daily(live=False, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.saved == [] and deps.sent == [] and deps.repo.inserted == []
    assert result.geo_dropped == 1 and result.kept == 1
    assert deps.ingestion_kwargs["persist_requested"] is False
    assert result.digest_jobs == 1 and result.digest_news == 1  # old-tcs already stored
    assert "dry run" in result.email_status
    assert (tmp_path / "p.html").read_text(encoding="utf-8").startswith("<!DOCTYPE html>")


def test_daily_live_sends_and_marks_everything(tmp_path, news_on):
    deps = FakeDeps(_found_jobs())
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert len(deps.saved) == 1  # foreign-only job never saved
    assert deps.sent and "1 remote" in deps.sent[0] and "1 news" in deps.sent[0]
    assert deps.alerts == ["job-0"] and deps.repo.marked == ["n0"]
    assert result.email_status.startswith("sent")


def test_daily_live_without_migration_skips_news(tmp_path, news_on):
    deps = FakeDeps(_found_jobs(), news_exists=False)
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert result.digest_news == 0 and "002_hiring_news" in result.news_note
    assert deps.sent  # jobs still emailed


def test_daily_live_nothing_new_or_mail_off(tmp_path, monkeypatch):
    monkeypatch.delenv("NEWS_ENABLED", raising=False)
    deps = FakeDeps([])
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert result.email_status == "not sent (nothing new)" and deps.sent == []
    deps = FakeDeps(_found_jobs(), mail_ready=False)
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert "EMAIL_ENABLED" in result.email_status and deps.alerts == []


def test_prefilter_accepts_live_titles_it_used_to_miss():
    for title in ("Full Stack Intern", "Django Trainee", "AI & Tech Internship", "ML Researcher",
                  "MERN Stack Developer Intern", "Frontend Intern", "LLM Engineer - Fresher"):
        result = prefilter_job({"title": title, "company_name": "Acme", "apply_url": "https://x.test/a"}, {})
        assert result.eligible_for_ai, title
    for title in ("Sales Executive", "Telecaller", "HR Recruiter", "Senior React Developer"):
        assert not prefilter_job({"title": title}, {}).eligible_for_ai, title


def test_news_drops_social_media_and_cleans_snippets():
    provider = SimpleNamespace(search=lambda q, max_results=10: [
        SearchResult(title="Wipro Recruitment 2026: Internship", url="https://m.facebook.com/p/1"),
        SearchResult(title="Wipro internship ad", url="https://www.instagram.com/p/2"),
        SearchResult(title="TCS opens internship applications", url="https://news.example/tcs",
                     snippet="# TCS iON\n\n  Applications open for   students")])
    collection = collect_news(provider, queries=["q"], per_run=1, now=NOW)
    assert [i.url for i in collection.items] == ["https://news.example/tcs"]
    assert collection.blocked == 2
    assert collection.items[0].snippet == "TCS iON Applications open for students"


def test_daily_unreachable_db_is_probed_once_and_tavily_jobs_reach_the_preview(tmp_path):
    lead = _job("Python Developer Intern", "Remote", True, apply_url="https://in.linkedin.com/jobs/view/1")

    class Deps(FakeDeps):
        def db_reachable(self):
            return False

        def load_candidate(self):  # must not be reached when the probe fails
            raise AssertionError("database used after a failed probe")

        def run_ingestion(self, **kwargs):
            return SimpleNamespace(summary=lambda: {"unique_jobs": 1}, filtered_out=0, jobs=[lead],
                                   writes_performed=False, gate_details="dry run")

    result = daily.run_daily(live=False, deps=Deps([]), preview_path=str(tmp_path / "p.html"))
    assert any("database unreachable" in note for note in result.notes)
    assert "in.linkedin.com/jobs/view/1" in (tmp_path / "p.html").read_text(encoding="utf-8")


def test_gmail_username_must_be_a_full_address():
    settings = MailSettings(enabled=True, username="aditya", password="x" * 16,
                            sender="me@gmail.com", recipients=["me@gmail.com"])
    with pytest.raises(MailError, match="full Gmail address"):
        send_email(settings, "s", "t", smtp_factory=lambda s: (_ for _ in ()).throw(AssertionError("no connect")))


def test_selection_skips_the_same_job_listed_on_another_site():
    rows = _rows(_job("Backend Developer Intern – CX1 Sigma", "Remote", True, company_name="Unilog"),
                 _job("Backend Developer Intern - CX1 Sigma", "Remote, India", True, company_name="unilog"))
    selection = select_digest_jobs(rows, CANDIDATE, NOW, DigestSettings())
    assert len(selection.jobs) == 1
    assert selection.skipped.get("same job on another site") == 1


def test_gemini_retries_transient_errors_then_gives_up(monkeypatch):
    import io
    import urllib.error
    from ai.providers import gemini
    from ai.providers.base import AIRequest

    ok_body = json.dumps({"candidates": [{"content": {"parts": [{"text": "{}"}]}}]}).encode()
    calls, waits = [], []

    def fake_urlopen(req, timeout):
        calls.append(1)
        if len(calls) <= 2:
            raise urllib.error.HTTPError("u", 429 if len(calls) == 1 else 503, "busy", {}, None)
        return io.BytesIO(ok_body)

    monkeypatch.setattr(gemini.urllib.request, "urlopen", fake_urlopen)
    provider = gemini.GeminiProvider(api_key="k", retries=2, retry_wait=20, sleep=waits.append)
    assert provider.generate(AIRequest(prompt="p")).text == "{}"
    assert waits == [20, 6.0]  # rate limit waits for the window; 503 retries quickly

    calls.clear()
    monkeypatch.setattr(gemini.urllib.request, "urlopen",
                        lambda req, timeout: (_ for _ in ()).throw(urllib.error.HTTPError("u", 401, "no", {}, None)))
    with pytest.raises(gemini.GeminiError) as info:
        gemini.GeminiProvider(api_key="k", retries=2, sleep=waits.append).generate(AIRequest(prompt="p"))
    assert info.value.kind == "unauthorized" and waits == [20, 6.0]  # never retried

    monkeypatch.delenv("GEMINI_RETRIES", raising=False)
    assert gemini.GeminiProvider(api_key="k").retries == 0  # opt-in only


# -- database waits and failed runs ---------------------------------------------------

class FlakyDbDeps(FakeDeps):
    """Database comes back after `down_for` failed checks (None = never)."""

    def __init__(self, jobs, down_for=None, **kw):
        super().__init__(jobs, **kw)
        self.down_for = down_for
        self.checks = 0

    def db_reachable(self):
        self.checks += 1
        return self.down_for is not None and self.checks > self.down_for


def test_live_run_waits_then_stops_before_searching_when_db_stays_down(tmp_path, news_on):
    deps = FlakyDbDeps(_found_jobs(), down_for=None)
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.checks == deps.db_wait_attempts == 5
    assert deps.waits == [60, 60, 60, 60]  # about four minutes of waiting, no wait after the last check
    assert result.failed and "database unreachable" in result.failure
    assert deps.sources_called == 0 and deps.saved == [] and deps.sent == [] and deps.alerts == []
    assert result.email_status == "not sent (database unreachable)"
    assert not (tmp_path / "p.html").exists()


def test_live_run_continues_when_db_comes_back(tmp_path, news_on):
    deps = FlakyDbDeps(_found_jobs(), down_for=2)
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.waits == [60, 60] and not result.failed
    assert "database reachable after waiting 120s" in result.notes
    assert deps.sent and deps.alerts == ["job-0"]


def test_dry_run_probes_once_without_waiting(tmp_path):
    deps = FlakyDbDeps(_found_jobs(), down_for=None)
    result = daily.run_daily(live=False, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.checks == 1 and deps.waits == [] and not result.failed
    assert any("database unreachable" in note for note in result.notes)
    assert (tmp_path / "p.html").exists()


def test_send_failure_marks_the_run_failed_and_nothing_as_sent(tmp_path, news_on):
    class Deps(FakeDeps):
        def send_email(self, settings, subject, text, html):
            raise OSError("smtp down")

    deps = Deps(_found_jobs())
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert result.failed and result.email_status.startswith("send failed")
    assert deps.alerts == [] and deps.repo.marked == []


def test_persist_note_names_the_real_reason(tmp_path, monkeypatch):
    monkeypatch.delenv("NEWS_ENABLED", raising=False)
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"),
                             deps=FakeDeps(_found_jobs(), persist=False))
    assert result.persist_note == "not saved (PERSIST_DISCOVERY is not true)"


def test_daily_command_exits_1_on_a_failed_run(monkeypatch, capsys):
    from worker import main as cli
    from worker.pipelines import daily as daily_module

    failed = daily_module.DailyResult(live=True, failed=True, failure="database unreachable", email_status="not sent")
    monkeypatch.setattr(daily_module, "run_daily", lambda **kw: failed)
    with pytest.raises(SystemExit) as exit_info:
        cli._run_daily(["--daily", "--live"])
    assert exit_info.value.code == 1
    assert "RUN FAILED: database unreachable" in capsys.readouterr().out
