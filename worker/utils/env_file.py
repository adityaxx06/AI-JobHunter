"""Minimal ``.env`` loader for unattended worker runs (stdlib only).

The scheduled ``--daily`` run starts from Windows Task Scheduler with an
empty environment, so it reads the repo-root ``.env`` itself. Rules:

- ``KEY=VALUE`` lines only; blank lines and ``#`` comments are ignored;
  an optional leading ``export`` is accepted.
- Surrounding single/double quotes are stripped from values.
- Variables already present in the process environment always win, so an
  explicit ``set``/``$env:`` override keeps working.
- Values are never logged or printed — only the count of keys loaded.
"""

import os
import re

_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

#: Repo-root ``.env`` (worker/utils/env_file.py -> repo root).
DEFAULT_ENV_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"
)


def parse_env_text(text: str) -> dict:
    """Parse ``.env`` content into a dict (pure function, never raises)."""
    values: dict = {}
    if not isinstance(text, str):
        return values
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export "):].strip()
        key, _, value = line.partition("=")
        key = key.strip()
        if not _KEY_RE.match(key):
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        values[key] = value
    return values


def load_env_file(path: str = DEFAULT_ENV_PATH, environ=None) -> int:
    """Load ``path`` into ``environ`` without overriding existing keys.

    Returns the number of keys newly set (0 when the file is missing).
    """
    target = os.environ if environ is None else environ
    try:
        with open(path, "r", encoding="utf-8-sig") as handle:
            parsed = parse_env_text(handle.read())
    except OSError:
        return 0
    loaded = 0
    for key, value in parsed.items():
        if key not in target:
            target[key] = value
            loaded += 1
    return loaded
