"""Tracker reminders in the email: interviews coming up and follow-ups. Offline."""

from datetime import datetime, timedelta, timezone

from worker.db import notification_repository as repo
from worker.notifications.digest import build_digest
from worker.notifications.selection import DigestSelection
from worker.pipelines import daily
from worker.tests.test_daily import FakeDeps, _found_jobs, news_on  # noqa: F401 (fixture)

NOW = datetime(2026, 12, 3, 2, 30, tzinfo=timezone.utc)
IST = timezone(timedelta(hours=5, minutes=30))
MORNING = datetime(2026, 12, 3, 8, 0, tzinfo=IST)
EVENING = datetime(2026, 12, 3, 19, 0, tzinfo=IST)
DASHBOARD = "http://localhost:3000/jobs"

UPCOMING = [{"job_id": "j-1", "title": "Python Intern", "company_name": "Acme", "status": "interview",
             "next_step_at": datetime(2026, 12, 4, 9, 30, tzinfo=timezone.utc)}]
FOLLOW_UPS = [{"job_id": "j-2", "title": "React <Intern>", "company_name": "Beta", "apply_url": "https://b.test",
               "applied_at": NOW - timedelta(days=9)}]


def _digest(local_now=MORNING, **kw):
    return build_digest(DigestSelection(), [], now=NOW, local_now=local_now, dashboard_url=DASHBOARD, **kw)


def test_coming_up_comes_first_with_a_local_time_and_a_dashboard_link():
    digest = _digest(upcoming=UPCOMING)
    assert not digest.empty and digest.upcoming_count == 1
    assert "1 coming up" in digest.subject
    assert "Interview: Fri 4 Dec, 3:00 PM" in digest.html          # 09:30 UTC in IST
    assert 'href="http://localhost:3000/jobs/j-1"' in digest.html
    assert digest.text.index("COMING UP") < digest.text.index("Sent by")
    assert "No new matches" not in digest.html


def test_follow_ups_ride_along_in_the_morning_only_and_never_send_an_email_alone():
    morning = _digest(follow_ups=FOLLOW_UPS)
    assert morning.follow_up_count == 1 and "1 to follow up" in morning.subject
    assert "Applied 9 days ago" in morning.html
    assert "React &lt;Intern&gt; at Beta" in morning.html and "<Intern>" not in morning.html
    assert morning.empty  # a reminder alone is not worth an email

    evening = _digest(local_now=EVENING, follow_ups=FOLLOW_UPS)
    assert evening.follow_up_count == 0 and "Follow up" not in evening.html


def test_follow_ups_sit_after_the_jobs_and_news():
    digest = _digest(follow_ups=FOLLOW_UPS, upcoming=UPCOMING)
    assert digest.text.index("COMING UP") < digest.text.index("FOLLOW UP")
    assert digest.html.index("Coming up") < digest.html.index("Follow up")


def test_bad_rows_and_unsafe_dashboard_urls_are_ignored():
    digest = build_digest(DigestSelection(), [], now=NOW, local_now=MORNING, dashboard_url="javascript:alert(1)",
                          upcoming=[None, "x", {"job_id": "j-1", "title": None, "status": None,
                                                "next_step_at": None}])
    assert digest.upcoming_count == 1
    assert "javascript" not in digest.html and "Untitled role" in digest.html


def test_live_run_sends_an_email_for_an_interview_even_with_no_new_jobs(tmp_path, monkeypatch):
    monkeypatch.delenv("NEWS_ENABLED", raising=False)
    deps = FakeDeps([])
    deps.reminders = {"upcoming": UPCOMING, "follow_ups": []}
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.sent and "1 coming up" in deps.sent[0]
    assert result.digest_upcoming == 1 and result.email_status.startswith("sent")


def test_reminder_failure_is_noted_and_the_run_goes_on(tmp_path, news_on):
    deps = FakeDeps(_found_jobs())
    deps.reminders = RuntimeError("boom")
    result = daily.run_daily(live=True, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.sent and not result.failed
    assert any("tracker reminders skipped" in note for note in result.notes)


def test_reminders_are_not_read_without_a_database(tmp_path, monkeypatch):
    monkeypatch.delenv("NEWS_ENABLED", raising=False)
    deps = FakeDeps(_found_jobs(), db=False)
    daily.run_daily(live=False, preview_path=str(tmp_path / "p.html"), deps=deps)
    assert deps.reminders_asked == 0


def test_queries_are_parameterised_and_scoped_to_the_profile(monkeypatch):
    calls = []
    monkeypatch.setattr(repo.db, "fetch_all", lambda sql, params=None: calls.append((sql, params)) or [])
    assert repo.load_follow_ups("p1", 7, 5) == []
    assert repo.load_upcoming_steps("p1", 3, 5) == []
    follow_sql, follow_params = calls[0]
    assert "a.status = 'applied'" in follow_sql and follow_params == ("p1", 7, 7, 5)
    upcoming_sql, upcoming_params = calls[1]
    assert "next_step_at >= NOW()" in upcoming_sql and upcoming_params == ("p1", 3, 5)


def test_deps_skip_upcoming_until_migration_003(monkeypatch):
    asked = []
    monkeypatch.setattr(repo, "load_follow_ups", lambda pid, days: asked.append(("follow", days)) or [])
    monkeypatch.setattr(repo, "load_upcoming_steps", lambda pid: asked.append(("upcoming",)) or [{"x": 1}])
    monkeypatch.setattr(repo, "has_next_step_column", lambda: False)
    monkeypatch.delenv("NOTIFY_FOLLOW_UP_DAYS", raising=False)
    assert daily.DailyDeps().load_reminders("p1") == {"follow_ups": [], "upcoming": []}
    assert asked == [("follow", 7)]

    monkeypatch.setattr(repo, "has_next_step_column", lambda: True)
    monkeypatch.setenv("NOTIFY_FOLLOW_UP_DAYS", "0")  # 0 turns follow-ups off
    asked.clear()
    assert daily.DailyDeps().load_reminders("p1")["upcoming"] == [{"x": 1}]
    assert asked == [("upcoming",)]
