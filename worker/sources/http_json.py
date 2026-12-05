"""Shared GET-JSON transport for keyed job APIs (SerpApi, Adzuna).

Same conservative rules as the ATS clients: stdlib ``urllib`` only, bounded
timeout, capped body size, no retries, typed errors. Both APIs take their
key as a query parameter, so **URLs are never logged or put into error
messages** — errors carry a caller-supplied label and an HTTP status only.

``opener(url, timeout)`` is injectable for offline tests and returns an
object with ``.status``/``.getcode()``, ``.headers`` and ``.read()``.
Real ``urllib`` raises ``HTTPError`` for non-2xx responses; that object is
itself a response, so it is routed through the same status checks.
"""

import json
import socket
import urllib.error
import urllib.request

MAX_RESPONSE_BYTES = 5 * 1024 * 1024
USER_AGENT = "AI-JobHunter/0.1 (+personal job alerts; conservative)"


class ApiError(Exception):
    """Base failure. ``kind``: unauthorized | rate_limited | bad_request |
    server | network | malformed. Never carries URLs or keys."""

    def __init__(self, label: str, kind: str, message: str, retry_after=None) -> None:
        super().__init__(f"{label}: {kind}: {message}")
        self.label = label
        self.kind = kind
        self.retry_after = retry_after


def _default_opener(url: str, timeout: float):
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    return urllib.request.urlopen(request, timeout=timeout)


def _status(response) -> object:
    status = getattr(response, "status", None)
    if status is None and hasattr(response, "getcode"):
        try:
            status = response.getcode()
        except Exception:
            status = None
    return status


def _retry_after(headers) -> object:
    try:
        value = headers.get("Retry-After") if hasattr(headers, "get") else None
        return None if value is None else max(0, int(str(value).strip()))
    except (TypeError, ValueError):
        return None


def _read_body(response, label: str) -> bytes:
    try:
        body = response.read(MAX_RESPONSE_BYTES + 1)
    except Exception as exc:
        raise ApiError(label, "network", f"failed reading response ({type(exc).__name__})")
    if len(body) > MAX_RESPONSE_BYTES:
        raise ApiError(label, "server", "response exceeded size cap")
    return body


def _error_detail(body: bytes) -> str:
    """Short API-provided error text (``{"error": "..."}``-style bodies)."""
    try:
        payload = json.loads(body.decode("utf-8"))
    except Exception:
        return ""
    if isinstance(payload, dict):
        for key in ("error", "exception", "display", "message"):
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()[:200]
    return ""


def get_json(url: str, *, label: str, timeout: float, opener=None) -> dict:
    """GET ``url`` and return the decoded JSON object (raises ApiError)."""
    opener = opener or _default_opener
    try:
        response = opener(url, timeout)
    except urllib.error.HTTPError as exc:  # non-2xx from real urllib
        response = exc
    except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError) as exc:
        raise ApiError(label, "network", f"network failure ({type(exc).__name__})")
    except Exception as exc:  # defensive: never leak unexpected failures as success
        raise ApiError(label, "network", f"unexpected transport failure ({type(exc).__name__})")

    status = _status(response)
    headers = getattr(response, "headers", {}) or {}
    if status is not None and status != 200:
        detail = _error_detail(_read_body(response, label)) if status < 500 else ""
        suffix = f" — {detail}" if detail else ""
        if status in (401, 403):
            raise ApiError(label, "unauthorized", f"HTTP {status} (check the API key){suffix}")
        if status == 429:
            raise ApiError(label, "rate_limited", f"HTTP 429 (rate/plan limit){suffix}",
                           retry_after=_retry_after(headers))
        if 500 <= status <= 599:
            raise ApiError(label, "server", f"HTTP {status}")
        raise ApiError(label, "bad_request", f"HTTP {status}{suffix}")

    body = _read_body(response, label)
    try:
        payload = json.loads(body.decode("utf-8"))
    except Exception:
        raise ApiError(label, "malformed", "invalid JSON response")
    if not isinstance(payload, dict):
        raise ApiError(label, "malformed", "unexpected response shape")
    return payload
