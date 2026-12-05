"""hiring_news persistence (migration 002). Parameterized SQL only.

Every function assumes the table exists; callers check ``table_exists()``
first so a database without migration 002 degrades to "news skipped"
instead of failing the whole daily run.
"""

import json

from worker.db import client as db


def table_exists() -> bool:
    row = db.fetch_one("SELECT to_regclass('public.hiring_news') IS NOT NULL AS present")
    return bool(row and row.get("present"))


def existing_urls(urls: list) -> set:
    """URLs already stored (any notification state)."""
    if not urls:
        return set()
    rows = db.fetch_all("SELECT url FROM public.hiring_news WHERE url = ANY(%s)", (list(urls),))
    return {row["url"] for row in rows or []}


def insert_items(items: list) -> int:
    """Insert new items (ON CONFLICT DO NOTHING). Returns rows inserted."""
    inserted = 0
    if not items:
        return 0
    with db.transaction() as tx:
        for item in items:
            tx.execute(
                """INSERT INTO public.hiring_news
                   (url, title, source_domain, snippet, company_name, opportunity_type,
                    summary, details, published_at, query)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                   ON CONFLICT (url) DO NOTHING
                   RETURNING id""",
                (item.url, item.title or item.url, item.source_domain or None,
                 item.snippet or None, item.company_name or None,
                 item.opportunity_type or None, item.summary or None,
                 json.dumps(item.details or {}), item.published_at, item.query or None),
            )
            row = tx.fetchone()
            if row is not None:
                item.db_id = str(row["id"])
                inserted += 1
    return inserted


def load_pending(lookback_days: int, limit: int) -> list:
    """Stored items not emailed yet, newest first (dicts)."""
    rows = db.fetch_all(
        """SELECT id, url, title, source_domain, snippet, company_name, opportunity_type,
                  summary, details, published_at, first_seen_at
           FROM public.hiring_news
           WHERE notified_at IS NULL
             AND first_seen_at >= NOW() - make_interval(days => %s)
           ORDER BY COALESCE(published_at, first_seen_at) DESC
           LIMIT %s""",
        (int(lookback_days), int(limit)),
    )
    return [dict(row) for row in rows or []]


def mark_notified(ids: list) -> int:
    if not ids:
        return 0
    row = db.execute(
        """WITH updated AS (
               UPDATE public.hiring_news SET notified_at = NOW()
               WHERE id = ANY(%s::uuid[]) AND notified_at IS NULL RETURNING 1)
           SELECT COUNT(*) AS n FROM updated""",
        ([str(i) for i in ids],),
    )
    return int((row or {}).get("n") or 0)
