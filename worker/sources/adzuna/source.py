"""Adzuna JobSource — one page per keyword, newest first, disabled-safe."""

import logging
from typing import Optional

from worker.models.job import SourceHealth
from worker.sources.adzuna import config as adzuna_config
from worker.sources.adzuna.client import AdzunaClient
from worker.sources.adzuna.parser import SOURCE_NAME, SOURCE_TYPE, parse_search_jobs
from worker.sources.base import JobSource

logger = logging.getLogger("ai-jobhunter.adzuna")


class AdzunaSource(JobSource):
    """Official Adzuna search (India by default)."""

    source_type = SOURCE_TYPE
    source_name = SOURCE_NAME

    def __init__(self, keywords: Optional[list] = None, enabled: Optional[bool] = None,
                 client: Optional[AdzunaClient] = None) -> None:
        self.keywords = list(keywords) if keywords is not None else adzuna_config.get_keywords()
        self.enabled = bool(enabled) if enabled is not None else adzuna_config.is_enabled()
        self.client = client or AdzunaClient()
        self.last_errors: list = []

    def discover_jobs(self, query: str = "", location: str = "", limit: int = 50) -> list:
        self.last_errors = []
        if not self.enabled or not self.client.is_configured():
            return []
        keywords = [query.strip()] if query.strip() else list(self.keywords)
        collected = []
        for keyword in keywords:
            if len(collected) >= max(0, int(limit)):
                break
            try:
                jobs = parse_search_jobs(self.client.search(keyword), self.client.country)
            except Exception as exc:
                message = f"keyword '{keyword}': {exc}"
                self.last_errors.append(message)
                logger.warning("adzuna %s", message)
                continue
            for job in jobs:
                job.raw_data["query"] = keyword
            collected.extend(jobs)
        return collected[: max(0, int(limit))]

    def health_check(self) -> SourceHealth:
        if not self.enabled:
            return SourceHealth(ok=False, message="adzuna disabled (ADZUNA_ENABLED is not true)")
        if not self.client.is_configured():
            return SourceHealth(ok=False, message="adzuna has no keys (ADZUNA_APP_ID / ADZUNA_APP_KEY)")
        return SourceHealth(ok=True, message=(
            f"adzuna ready (country {self.client.country}, {len(self.keywords)} keyword(s))"))
