"""Shared test setup for the API tests."""

import os

import pytest

# The API tests run with login switched off, whatever the local .env says
# (environment variables win over .env). tests/test_auth.py switches it on
# for its own cases.
os.environ["AUTH_ENABLED"] = "false"


@pytest.fixture(autouse=True)
def _forget_next_step_support():
    """Each test starts without a cached answer about migration 003.

    ``supports_next_step()`` caches whether applications.next_step_at exists;
    a test that stubs the database must not leak its answer into the next one.
    """
    from app.db.repositories import applications, profiles

    from app.core import auth

    for cache in (applications._NEXT_STEP, profiles._PROJECTS):
        cache.update(supported=False, checked_at=None)
    auth._profile_cache.clear()
    yield
    for cache in (applications._NEXT_STEP, profiles._PROJECTS):
        cache.update(supported=False, checked_at=None)
    auth._profile_cache.clear()
