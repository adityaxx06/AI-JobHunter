"""Google Jobs JobSource (SerpApi) — budget-capped, rotating, disabled-safe.

With GOOGLE_JOBS_ENABLED unset or SERPAPI_API_KEY missing this returns []
and says why in ``health_check`` — the pipeline stays healthy. Each run
spends at most ``queries_per_run`` searches, picked by rotation so the full
query list is covered across morning/evening runs. Per-query failures land
in ``last_errors`` while other queries still contribute.
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from worker.models.job import SourceHealth
from worker.sources.base import JobSource
from worker.sources.google_jobs import config as gj_config
from worker.sources.google_jobs.client import GoogleJobsClient
from worker.sources.google_jobs.parser import SOURCE_NAME, SOURCE_TYPE, parse_search_jobs
from worker.utils.rotation import select_rotating

logger = logging.getLogger("ai-jobhunter.google_jobs")


class GoogleJobsSource(JobSource):
    """Google Jobs search across LinkedIn/Naukri/Indeed/Internshala/etc."""

    source_type = SOURCE_TYPE
    source_name = SOURCE_NAME

    def __init__(self, queries: Optional[list] = None, enabled: Optional[bool] = None,
                 queries_per_run: Optional[int] = None, client: Optional[GoogleJobsClient] = None,
                 clock=None) -> None:
        self.queries = list(queries) if queries is not None else gj_config.get_queries()
        self.enabled = bool(enabled) if enabled is not None else gj_config.is_enabled()
        self.queries_per_run = (int(queries_per_run) if queries_per_run is not None
                                else gj_config.get_queries_per_run())
        self.client = client or GoogleJobsClient()
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.last_errors: list = []
        self.last_queries: list = []

    def planned_queries(self, query: str = "") -> list:
        """Queries this run would spend credits on (rotation applied)."""
        if query.strip():
            return [query.strip()]
        return select_rotating(self.queries, self.queries_per_run, self.clock())

    def discover_jobs(self, query: str = "", location: str = "", limit: int = 50) -> list:
        self.last_errors = []
        self.last_queries = []
        if not self.enabled or not self.client.is_configured():
            return []
        now = self.clock()
        collected = []
        for item in self.planned_queries(query):
            if len(collected) >= max(0, int(limit)):
                break
            self.last_queries.append(item)
            try:
                jobs = parse_search_jobs(self.client.search(item), now)
            except Exception as exc:
                message = f"query '{item}': {exc}"
                self.last_errors.append(message)
                logger.warning("google_jobs %s", message)
                continue
            for job in jobs:
                job.raw_data["query"] = item
            collected.extend(jobs)
        return collected[: max(0, int(limit))]

    def health_check(self) -> SourceHealth:
        if not self.enabled:
            return SourceHealth(ok=False, message="google_jobs disabled (GOOGLE_JOBS_ENABLED is not true)")
        if not self.client.is_configured():
            return SourceHealth(ok=False, message="google_jobs has no key (SERPAPI_API_KEY missing)")
        return SourceHealth(ok=True, message=(
            f"google_jobs ready ({len(self.queries)} queries, {self.queries_per_run}/run)"))
