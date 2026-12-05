"""Shared test setup for the API tests."""

import pytest


@pytest.fixture(autouse=True)
def _forget_next_step_support():
    """Each test starts without a cached answer about migration 003.

    ``supports_next_step()`` caches whether applications.next_step_at exists;
    a test that stubs the database must not leak its answer into the next one.
    """
    from app.db.repositories import applications

    applications._NEXT_STEP.update(supported=False, checked_at=None)
    yield
    applications._NEXT_STEP.update(supported=False, checked_at=None)
