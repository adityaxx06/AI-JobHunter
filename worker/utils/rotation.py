"""Deterministic query rotation for budget-capped APIs.

Free tiers (SerpApi ≈ 250 searches/month, Tavily ≈ 1,000 credits/month)
cannot afford every configured query on every run. Instead each run takes
a different window of ``per_run`` queries; the window advances once per
``period_hours`` (default 12 h = one morning/evening slot), so every query
is covered over a few runs and a re-run inside the same slot repeats the
same queries (cache-friendly, predictable cost).
"""

from datetime import datetime, timezone

DEFAULT_PERIOD_HOURS = 12


def slot_index(now: datetime = None, period_hours: int = DEFAULT_PERIOD_HOURS) -> int:
    """Number of whole periods since the Unix epoch (stable within a slot)."""
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    period = max(1, int(period_hours)) * 3600
    return int(now.timestamp() // period)


def select_rotating(items: list, per_run: int, now: datetime = None,
                    period_hours: int = DEFAULT_PERIOD_HOURS) -> list:
    """Pick ``per_run`` items, advancing the window by ``per_run`` each slot."""
    items = [item for item in (items or []) if item]
    per_run = max(0, int(per_run))
    if not items or per_run == 0:
        return []
    if per_run >= len(items):
        return list(items)
    start = (slot_index(now, period_hours) * per_run) % len(items)
    return [items[(start + offset) % len(items)] for offset in range(per_run)]
