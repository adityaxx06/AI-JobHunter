"""Google Jobs (SerpApi) + Adzuna connectors. Fully offline — HTTP is faked.

Fixtures mirror the documented response shapes (serpapi.com/google-jobs-api,
developer.adzuna.com/docs/search).
"""

import io
import json
import urllib.error
from datetime import datetime, timedelta, timezone

import pytest

from worker.sources import http_json
from worker.sources.adzuna.client import AdzunaClient
from worker.sources.adzuna.parser import parse_job as parse_adzuna_job
from worker.sources.adzuna.parser import parse_search_jobs as parse_adzuna
from worker.sources.adzuna.source import AdzunaSource
from worker.sources.google_jobs.client import GoogleJobsClient
from worker.sources.google_jobs.parser import parse_job, parse_relative_age, parse_search_jobs
from worker.sources.google_jobs.source import GoogleJobsSource

NOW = datetime(2026, 12, 3, 6, 0, tzinfo=timezone.utc)


class FakeResponse:
    def __init__(self, payload, status=200, headers=None):
        self._body = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        self.status = status
        self.headers = headers or {}

    def read(self, *args):
        return self._body


def _gj_item(**overrides):
    item = {
        "title": "Python Developer Intern",
        "company_name": "Acme Labs",
        "location": "Bengaluru, Karnataka, India",
        "via": "LinkedIn",
        "description": "Build APIs with Python and FastAPI.",
        "extensions": ["2 days ago", "Internship"],
        "detected_extensions": {"posted_at": "2 days ago", "schedule_type": "Internship"},
        "apply_options": [
            {"title": "LinkedIn", "link": "https://www.linkedin.com/jobs/view/123?utm_campaign=google_jobs_apply&utm_source=google"},
            {"title": "Naukri", "link": "https://www.naukri.com/job/456"},
        ],
        "share_link": "https://www.google.com/search?q=python&ibp=htl;jobs#htidocid=abc",
        "job_id": "eyJqb2JfdGl0bGUiOiJQeXRob24ifQ==",
    }
    item.update(overrides)
    return item


# -- Google Jobs parser ---------------------------------------------------------

@pytest.mark.parametrize("label,expected", [
    ("2 days ago", NOW - timedelta(days=2)),
    ("5 hours ago", NOW - timedelta(hours=5)),
    ("30+ days ago", NOW - timedelta(days=30)),
    ("1 week ago", NOW - timedelta(days=7)),
    ("Just posted", NOW),
    ("Today", NOW),
    ("", None),
    ("Full-time", None),
])
def test_relative_age(label, expected):
    assert parse_relative_age(label, NOW) == expected


def test_google_job_maps_documented_fields():
    job = parse_job(_gj_item(), NOW)
    assert job.title == "Python Developer Intern"
    assert job.company_name == "Acme Labs"
    assert job.source_name == "google_jobs" and job.source_type == "job_board"
    # first apply option, tracking params stripped (stable dedupe key)
    assert job.apply_url == "https://www.linkedin.com/jobs/view/123"
    assert job.posted_at == NOW - timedelta(days=2)
    assert job.raw_data["via"] == "LinkedIn"
    assert job.raw_data["posted_at_label"] == "2 days ago"
    assert job.employment_type == "Internship"
    assert job.is_remote is False


def test_google_job_remote_detection_and_missing_location():
    job = parse_job(_gj_item(location="", detected_extensions={"work_from_home": True}), NOW)
    assert job.is_remote is True and job.location == "Remote"
    job = parse_job(_gj_item(location="Anywhere"), NOW)
    assert job.is_remote is True


def test_google_job_falls_back_to_share_link_and_skips_linkless():
    job = parse_job(_gj_item(apply_options=[]), NOW)
    assert job.apply_url.startswith("https://www.google.com/search")
    jobs = parse_search_jobs({"jobs_results": [_gj_item(apply_options=[], share_link=""), _gj_item(title="")]}, NOW)
    assert jobs == []


def test_google_job_via_prefix_and_no_date():
    job = parse_job(_gj_item(via="via Naukri.com", detected_extensions={}, extensions=["Internship"]), NOW)
    assert job.raw_data["via"] == "Naukri.com"
    assert job.posted_at is None  # never guessed


# -- Google Jobs client ------------------------------------------------------------

def test_google_client_url_and_no_results_error():
    seen = {}

    def opener(url, timeout):
        seen["url"] = url
        return FakeResponse({"error": "Google hasn't returned any results for this query."})

    client = GoogleJobsClient(api_key="SECRET", location="India", timeout=5, opener=opener)
    assert client.search("python intern") == {"jobs_results": []}
    assert "engine=google_jobs" in seen["url"] and "gl=in" in seen["url"] and "location=India" in seen["url"]


def test_google_client_errors_never_leak_key():
    def opener(url, timeout):
        raise urllib.error.HTTPError(url, 401, "Unauthorized", {}, io.BytesIO(b'{"error": "Invalid API key."}'))

    client = GoogleJobsClient(api_key="SECRET-KEY-123", location="India", timeout=5, opener=opener)
    with pytest.raises(http_json.ApiError) as info:
        client.search("python intern")
    assert info.value.kind == "unauthorized"
    assert "SECRET-KEY-123" not in str(info.value)


def test_google_client_rate_limit_and_api_error():
    client = GoogleJobsClient(api_key="k", timeout=5, opener=lambda u, t: FakeResponse({}, status=429, headers={"Retry-After": "7"}))
    with pytest.raises(http_json.ApiError) as info:
        client.search("x")
    assert info.value.kind == "rate_limited" and info.value.retry_after == 7
    client = GoogleJobsClient(api_key="k", timeout=5, opener=lambda u, t: FakeResponse({"error": "Your account has run out of searches."}))
    with pytest.raises(http_json.ApiError) as info:
        client.search("x")
    assert "run out of searches" in str(info.value)


def test_google_client_missing_key():
    with pytest.raises(http_json.ApiError):
        GoogleJobsClient(api_key="", timeout=5, opener=lambda u, t: FakeResponse({})).search("x")


# -- Google Jobs source ------------------------------------------------------------

class FakeGoogleClient:
    def __init__(self, fail_on=()):
        self.calls = []
        self.fail_on = set(fail_on)

    def is_configured(self):
        return True

    def search(self, query):
        self.calls.append(query)
        if query in self.fail_on:
            raise http_json.ApiError("google_jobs", "server", "HTTP 500")
        return {"jobs_results": [_gj_item(title=f"{query} role", job_id=query)]}


def test_google_source_disabled_is_idle():
    client = FakeGoogleClient()
    source = GoogleJobsSource(queries=["a"], enabled=False, client=client)
    assert source.discover_jobs() == [] and client.calls == []
    assert source.health_check().ok is False


def test_google_source_spends_only_queries_per_run_and_rotates():
    client = FakeGoogleClient()
    queries = ["q1", "q2", "q3", "q4", "q5"]
    morning = GoogleJobsSource(queries=queries, enabled=True, queries_per_run=2, client=client, clock=lambda: NOW)
    morning.discover_jobs()
    evening = GoogleJobsSource(queries=queries, enabled=True, queries_per_run=2, client=client,
                               clock=lambda: NOW + timedelta(hours=12))
    evening.discover_jobs()
    assert len(client.calls) == 4
    assert client.calls[:2] != client.calls[2:]  # different window each slot


def test_google_source_isolates_query_failures():
    client = FakeGoogleClient(fail_on={"q1"})
    source = GoogleJobsSource(queries=["q1", "q2"], enabled=True, queries_per_run=2, client=client, clock=lambda: NOW)
    jobs = source.discover_jobs()
    assert [j.raw_data["query"] for j in jobs] == ["q2"]
    assert len(source.last_errors) == 1 and "q1" in source.last_errors[0]


# -- Adzuna --------------------------------------------------------------------------

def _adzuna_item(**overrides):
    item = {
        "__CLASS__": "Adzuna::API::Response::Job",
        "id": "4711",
        "title": "Junior <strong>Python</strong> Developer",
        "description": "We are hiring a <strong>Python</strong> fresher...",
        "created": "2026-12-02T09:30:00Z",
        "redirect_url": "https://www.adzuna.in/land/ad/4711?se=abc",
        "company": {"__CLASS__": "Adzuna::API::Response::Company", "display_name": "Globex India"},
        "location": {"__CLASS__": "Adzuna::API::Response::Location", "display_name": "Pune, Maharashtra",
                     "area": ["India", "Maharashtra", "Pune"]},
        "salary_min": 300000.0,
        "salary_max": 450000.0,
        "salary_is_predicted": "0",
        "contract_time": "full_time",
        "category": {"label": "IT Jobs", "tag": "it-jobs"},
    }
    item.update(overrides)
    return item


def test_adzuna_maps_documented_fields():
    job = parse_adzuna_job(_adzuna_item(), "in")
    assert job.title == "Junior Python Developer"  # highlight markup removed
    assert job.company_name == "Globex India"
    assert job.location == "Pune, Maharashtra, India"  # country appended for the geo gate
    assert job.posted_at == datetime(2026, 12, 2, 9, 30, tzinfo=timezone.utc)
    assert (job.salary_min, job.salary_max, job.salary_currency) == (300000, 450000, "INR")
    assert job.employment_type == "full-time"
    assert job.raw_data["via"] == "Adzuna" and job.source_name == "adzuna"


def test_adzuna_drops_predicted_salary_and_detects_remote():
    job = parse_adzuna_job(_adzuna_item(salary_is_predicted="1", title="Remote React Developer"), "in")
    assert job.salary_min is None and job.salary_max is None
    assert job.is_remote is True


def test_adzuna_skips_unusable_items():
    payload = {"results": [_adzuna_item(redirect_url="javascript:alert(1)"), _adzuna_item(title=""), "junk"]}
    assert parse_adzuna(payload, "in") == []


def test_adzuna_client_url_has_filters():
    seen = {}

    def opener(url, timeout):
        seen["url"] = url
        return FakeResponse({"results": [_adzuna_item()]})

    client = AdzunaClient(app_id="ID", app_key="KEY", country="in", where="", max_days_old=3,
                          results_per_page=50, timeout=5, opener=opener)
    payload = client.search("python developer")
    assert "/jobs/in/search/1?" in seen["url"]
    assert "max_days_old=3" in seen["url"] and "sort_by=date" in seen["url"]
    assert len(payload["results"]) == 1


def test_adzuna_source_disabled_and_failure_isolation():
    class Client:
        country = "in"

        def __init__(self):
            self.calls = []

        def is_configured(self):
            return True

        def search(self, keyword):
            self.calls.append(keyword)
            if keyword == "bad":
                raise http_json.ApiError("adzuna", "server", "HTTP 503")
            return {"results": [_adzuna_item(id=keyword)]}

    client = Client()
    assert AdzunaSource(keywords=["a"], enabled=False, client=client).discover_jobs() == []
    source = AdzunaSource(keywords=["bad", "good"], enabled=True, client=client)
    jobs = source.discover_jobs()
    assert [j.external_id for j in jobs] == ["good"]
    assert len(source.last_errors) == 1


def test_google_jobs_new_format_reads_age_and_schedule_from_extensions():
    from worker.sources.google_jobs.parser import parse_job as parse_google_job
    now = datetime(2026, 12, 4, 8, 0, tzinfo=timezone.utc)
    item = {"title": "Walk-in || Python Software Developer", "company_name": "Acme", "location": "Pune, Maharashtra, India",
            "via": "Naukri.com", "extensions": ["8 days ago", "₹20K–₹40K a month", "Full–time"],
            "apply_options": [{"title": "Naukri", "link": "https://www.naukri.com/job/1"}]}
    job = parse_google_job(item, now)
    assert job.posted_at == now - timedelta(days=8)
    assert job.raw_data["posted_at_label"] == "8 days ago"
    assert job.employment_type == "Full-time"
    undated = parse_google_job(dict(item, extensions=["Full–time"]), now)
    assert undated.posted_at is None  # no date shown -> never guessed


def test_google_jobs_repairs_double_encoded_text():
    from worker.sources.google_jobs.parser import fix_mojibake, parse_job as parse_google_job
    assert fix_mojibake("Junior Software Engineer â€“ Fresher AI/ML") == "Junior Software Engineer – Fresher AI/ML"
    assert fix_mojibake("Plain – text ₹") == "Plain – text ₹"
    job = parse_google_job({"title": "Engineer â€“ Fresher", "company_name": "Acme",
                            "share_link": "https://www.google.com/search?q=x"})
    assert job.title == "Engineer – Fresher"
