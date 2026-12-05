"""Pay parsing, monthly conversion, labels and the minimum-stipend filter. Offline."""

from datetime import datetime, timedelta, timezone

import pytest

from worker.models.job import DiscoveredJob
from worker.notifications.selection import DigestSettings, rows_from_normalized, select_digest_jobs
from worker.processors.normalizer.job_normalizer import normalize_job
from worker.processors.normalizer.pay import format_pay, monthly_range, parse_pay_text
from worker.sources.google_jobs.parser import parse_job
from worker.tests.test_google_jobs_adzuna import _gj_item

NOW = datetime(2026, 12, 3, 2, 30, tzinfo=timezone.utc)


@pytest.mark.parametrize("text, expected", [
    ("Stipend: ₹10,000/month", (10_000, 10_000, "month")),
    ("₹15K–₹20K a month", (15_000, 20_000, "month")),
    ("Stipend 10,000/- per month", (10_000, 10_000, "month")),
    ("stipend of 8000-12000 per month", (8_000, 12_000, "month")),
    ("Salary: 15-20k per month", (15_000, 20_000, "month")),
    ("INR 25,000 monthly", (25_000, 25_000, "month")),
    ("Stipend: ₹ 12000 pm", (12_000, 12_000, "month")),
    ("3-5 LPA", (300_000, 500_000, "year")),
    ("CTC 4.5 LPA", (450_000, 450_000, "year")),
    ("₹4,00,000 per annum", (400_000, 400_000, "year")),
    ("Rs. 3,00,000 - 4,50,000 p.a.", (300_000, 450_000, "year")),
    ("Office hours 10-7 pm, stipend ₹15,000 per month", (15_000, 15_000, "month")),
])
def test_reads_common_indian_pay_formats(text, expected):
    info = parse_pay_text(text)
    assert (info.minimum, info.maximum, info.period) == expected
    assert info.currency == "INR"


@pytest.mark.parametrize("text", [
    "2 years of experience", "1 year contract", "Work 10 am - 6 pm", "Shift: 9am to 6pm",
    "Raised ₹50 crore last year", "We pay $2,000 a month", "Fee ₹500 per month",
    "Shift 9 to 6 every day", "10 pages", "Join a 6 month internship", "", None,
])
def test_ignores_text_that_is_not_pay(text):
    assert parse_pay_text(text) is None


def test_known_pay_fields_need_no_rupee_marker_but_never_read_dollars():
    assert parse_pay_text("15K–20K a month", require_marker=False).maximum == 20_000
    assert parse_pay_text("15K–20K a month") is None  # free text needs a marker
    assert parse_pay_text("$50K–$70K a year", require_marker=False) is None


def test_monthly_range():
    assert monthly_range(10_000, 15_000, "INR", "month") == (10_000, 15_000)
    assert monthly_range(300_000, 600_000, "INR", "year") == (25_000, 50_000)
    assert monthly_range(5_000, 15_000) == (5_000, 15_000)          # no period: small = monthly
    assert monthly_range(300_000, 480_000) == (25_000, 40_000)      # no period: large = yearly
    assert monthly_range(None, 12_000) == (12_000, 12_000)
    assert monthly_range(50_000, 70_000, "USD", "year") is None
    assert monthly_range(None, None) is None
    assert monthly_range(500, 900, "INR", "hour") is None


def test_format_pay():
    assert format_pay(15_000, 20_000, "INR", "month") == "₹15k–20k/month"
    assert format_pay(12_500, 12_500, "INR", "month") == "₹12.5k/month"
    assert format_pay(300_000, 450_000, "INR", "year") == "₹3–4.5 LPA"
    assert format_pay(5_000, 15_000) == "₹5k–15k/month"
    assert format_pay(50_000, 70_000, "USD", "year") == "USD 50,000–70,000/year"
    assert format_pay(None, None) == ""


def test_google_jobs_salary_line_is_read():
    job = parse_job(_gj_item(detected_extensions={"posted_at": "2 days ago", "salary": "₹15K–₹20K a month"}), NOW)
    assert (job.salary_min, job.salary_max, job.salary_period) == (15_000, 20_000, "month")
    job = parse_job(_gj_item(detected_extensions={}, extensions=["2 days ago", "12K–18K a month"]), NOW)
    assert (job.salary_min, job.salary_max, job.salary_period) == (12_000, 18_000, "month")
    job = parse_job(_gj_item(), NOW)
    assert job.salary_min is None and job.salary_period is None


def test_normalizer_fills_blank_pay_from_the_description_only():
    job = DiscoveredJob(title="Python Intern", description="Stipend: ₹12,000 per month. Duration 6 months.",
                        apply_url="https://x.test/1")
    normalize_job(job)
    assert (job.salary_min, job.salary_max, job.salary_period) == (12_000, 12_000, "month")

    given = DiscoveredJob(title="Python Intern", description="Stipend: ₹12,000 per month",
                          salary_min=20_000, salary_max=25_000, apply_url="https://x.test/2")
    normalize_job(given)
    assert (given.salary_min, given.salary_max, given.salary_period) == (20_000, 25_000, None)


def _remote_job(title, description, **kw):
    return normalize_job(DiscoveredJob(
        title=title, company_name="Acme", location="Remote", is_remote=True,
        description=description + " Fresher role building Python APIs. " * 8,
        apply_url=f"https://jobs.example.com/{abs(hash(title))}", source_type="job_board",
        source_name="google_jobs", posted_at=NOW - timedelta(days=1), **kw))


def test_minimum_stipend_drops_known_low_pay_keeps_unknown_and_labels_it():
    rows = rows_from_normalized([
        _remote_job("Python Developer Intern", "Stipend: ₹5,000 per month."),
        _remote_job("Backend Developer Intern", "Stipend: ₹10,000 - ₹20,000 per month."),
        _remote_job("React Developer Intern", ""),
    ])
    candidate = {"profile_id": "p1", "skills": ["Python", "React"], "remote_ok": True, "minimum_stipend": 15_000}
    selection = select_digest_jobs(rows, candidate, NOW, DigestSettings(min_score_remote=0))
    by_title = {job.title: job for job in selection.jobs}
    assert "Python Developer Intern" not in by_title                      # ₹5k < ₹15k
    assert by_title["Backend Developer Intern"].salary_text == "₹10k–20k/month"  # top of range reaches it
    assert by_title["React Developer Intern"].salary_text == "Pay not listed"
    assert selection.skipped.get("pay below your minimum stipend") == 1


def test_no_minimum_stipend_means_no_pay_filter_and_no_label():
    rows = rows_from_normalized([_remote_job("Python Developer Intern", "Stipend: ₹5,000 per month."),
                                 _remote_job("React Developer Intern", "")])
    selection = select_digest_jobs(rows, {"profile_id": "p1", "skills": ["Python"], "remote_ok": True},
                                   NOW, DigestSettings(min_score_remote=0))
    texts = {job.title: job.salary_text for job in selection.jobs}
    assert texts == {"Python Developer Intern": "₹5k/month", "React Developer Intern": ""}
