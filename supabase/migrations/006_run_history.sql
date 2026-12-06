-- 006_run_history.sql — the daily-run history, kept in the database too.
--
-- Run once in the Supabase SQL editor, after 005. Safe to re-run.
--
-- The worker writes a short record of every daily run (counts and fixed
-- status words only, never addresses, keys or raw errors) to
-- automation/logs/run_history.json on the computer that runs it. An API
-- hosted elsewhere (Vercel) can't read that file, so after each run the
-- worker also copies its newest 30 records into this table, and
-- GET /api/runs reads both. Until this is applied, the worker skips the copy
-- and the dashboard shows run status only when the API runs on the same
-- computer as the worker.
--
-- Only the API and the worker (DATABASE_URL) read or write it: row-level
-- security is on with no policies, so Supabase's Data API never serves it.

CREATE TABLE IF NOT EXISTS public.run_history (
  started_at  TIMESTAMPTZ PRIMARY KEY,
  finished_at TIMESTAMPTZ NULL,
  entry       JSONB       NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.run_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.run_history FROM anon, authenticated;
