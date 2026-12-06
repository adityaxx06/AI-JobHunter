"""Vercel entry point for the API (README, "Deploy").

Vercel looks for a FastAPI instance named ``app`` in api/index.py and sends
every request to it, so routes keep their /api/... paths. The app lives in
backend/ and imports the shared worker/ and ai/ packages from the repo root,
so both folders go on the import path first. Locally, keep starting the API
with uvicorn (start_dashboard.ps1); this file is only for the deployment.
"""

import os
import sys

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for _path in (_ROOT, os.path.join(_ROOT, "backend")):  # backend ends up first
    if _path not in sys.path:
        sys.path.insert(0, _path)

from app.main import app  # noqa: E402,F401  (the object Vercel serves)
