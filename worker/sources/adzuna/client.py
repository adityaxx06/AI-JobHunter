"""HTTP client for Adzuna's job search endpoint (first page only).

Documented format (developer.adzuna.com/overview, /docs/search):
``GET https://api.adzuna.com/v1/api/jobs/{country}/search/{page}?app_id=..&app_key=..``
with ``what``, ``where``, ``results_per_page``, ``max_days_old``,
``sort_by`` and ``content-type=application/json``; the response carries
``results[]``. Credentials travel in the query string, so the URL is never
logged and never appears in errors (see worker/sources/http_json.py).
"""

import urllib.parse

from worker.sources import http_json
from worker.sources.adzuna import config as adzuna_config

API_ROOT = "https://api.adzuna.com/v1/api/jobs"
LABEL = "adzuna"


class AdzunaClient:
    """One keyword search against one country (page 1, bounded)."""

    def __init__(self, app_id: str = "", app_key: str = "", country: str = "",
                 where: str = "", max_days_old: int = None, results_per_page: int = None,
                 timeout: float = None, opener=None) -> None:
        env_id, env_key = adzuna_config.get_credentials()
        self.app_id = app_id or env_id
        self.app_key = app_key or env_key
        self.country = (country or adzuna_config.get_country()).lower()
        self.where = where if where else adzuna_config.get_where()
        self.max_days_old = max_days_old or adzuna_config.get_max_days_old()
        self.results_per_page = results_per_page or adzuna_config.get_results_per_page()
        self.timeout = timeout if timeout is not None else adzuna_config.get_timeout()
        self.opener = opener

    def is_configured(self) -> bool:
        return bool(self.app_id and self.app_key)

    def search_url(self, keyword: str) -> str:
        """Request URL (contains credentials — callers must never log it)."""
        params = [
            ("app_id", self.app_id),
            ("app_key", self.app_key),
            ("what", keyword.strip()),
            ("results_per_page", str(self.results_per_page)),
            ("max_days_old", str(self.max_days_old)),
            ("sort_by", "date"),
            ("content-type", "application/json"),
        ]
        if self.where:
            params.insert(3, ("where", self.where))
        path = f"{API_ROOT}/{urllib.parse.quote(self.country)}/search/1"
        return path + "?" + urllib.parse.urlencode(params)

    def search(self, keyword: str) -> dict:
        if not self.is_configured():
            raise http_json.ApiError(LABEL, "unauthorized", "ADZUNA_APP_ID / ADZUNA_APP_KEY missing")
        if not keyword or not keyword.strip():
            return {"results": []}
        return http_json.get_json(self.search_url(keyword), label=f"{LABEL} '{keyword.strip()}'",
                                  timeout=self.timeout, opener=self.opener)
