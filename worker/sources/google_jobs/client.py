"""HTTP client for SerpApi's Google Jobs engine (one page per query).

Documented request (https://serpapi.com/google-jobs-api):
``GET https://serpapi.com/search?engine=google_jobs&q=...&location=...&gl=in&hl=en&api_key=...``
returning ``{"jobs_results": [...], "serpapi_pagination": {...}}``. Up to 10
results per page; pagination (``next_page_token``) is deliberately not
walked — one search credit per query. ``start`` is discontinued by Google.

The key travels in the query string (SerpApi convention), so the URL is
never logged and never appears in errors (see worker/sources/http_json.py).
"""

import urllib.parse

from worker.sources import http_json
from worker.sources.google_jobs import config as gj_config

SEARCH_ENDPOINT = "https://serpapi.com/search"
LABEL = "google_jobs"

#: SerpApi answers an empty Google page with an ``error`` string, not jobs.
_NO_RESULTS_MARKERS = ("hasn't returned any results", "has not returned any results", "no results")


class GoogleJobsClient:
    """One Google Jobs search (single page, bounded)."""

    def __init__(self, api_key: str = "", location: str = "", timeout: float = None,
                 opener=None) -> None:
        self.api_key = api_key or gj_config.get_api_key()
        self.location = location or gj_config.get_location()
        self.timeout = timeout if timeout is not None else gj_config.get_timeout()
        self.opener = opener

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def search_url(self, query: str) -> str:
        """Request URL (contains the key — callers must never log it)."""
        params = [
            ("engine", "google_jobs"),
            ("q", query.strip()),
            ("location", self.location),
            ("hl", "en"),
            ("api_key", self.api_key),
        ]
        if self.location.strip().lower() == "india":
            params.insert(3, ("gl", "in"))
        return SEARCH_ENDPOINT + "?" + urllib.parse.urlencode(params)

    def search(self, query: str) -> dict:
        """Return the decoded response (``jobs_results`` may be empty)."""
        if not self.is_configured():
            raise http_json.ApiError(LABEL, "unauthorized", "SERPAPI_API_KEY is missing")
        if not query or not query.strip():
            return {"jobs_results": []}
        payload = http_json.get_json(
            self.search_url(query), label=f"{LABEL} '{query.strip()}'",
            timeout=self.timeout, opener=self.opener)
        error = payload.get("error")
        if isinstance(error, str) and error.strip():
            if any(marker in error.lower() for marker in _NO_RESULTS_MARKERS):
                return {"jobs_results": []}
            raise http_json.ApiError(f"{LABEL} '{query.strip()}'", "bad_request", error.strip()[:200])
        return payload
