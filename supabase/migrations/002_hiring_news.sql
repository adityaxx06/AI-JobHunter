-- 002_hiring_news.sql — hiring announcements for the email digest.
--
-- Stores news items such as "TCS opens 2027 internship applications" or
-- "Infosys off-campus drive for freshers", found by the worker's news step
-- (Tavily news search -> keyword screen -> optional Gemini summary).
-- One row per article URL; notified_at marks items already emailed so a
-- story is never sent twice. Additive and idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS public.hiring_news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  source_domain TEXT,
  snippet TEXT,
  company_name TEXT,
  opportunity_type TEXT,          -- internship | fresher_hiring | hiring_challenge | other
  summary TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,  -- roles, eligibility, deadline, location_scope
  published_at TIMESTAMPTZ NULL,  -- provider's best estimate; NULL when unknown
  query TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notified_at TIMESTAMPTZ NULL,
  CONSTRAINT hiring_news_url_unique UNIQUE (url)
);

CREATE INDEX IF NOT EXISTS idx_hiring_news_first_seen_at ON public.hiring_news (first_seen_at);
CREATE INDEX IF NOT EXISTS idx_hiring_news_notified_at ON public.hiring_news (notified_at);

-- Same posture as jobs/companies: public read, writes only from the
-- backend/worker connection (no write policy for anon/authenticated).
ALTER TABLE public.hiring_news ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hiring_news_public_read ON public.hiring_news;
CREATE POLICY hiring_news_public_read ON public.hiring_news
  FOR SELECT TO authenticated, anon USING (true);

-- Fast "already emailed?" checks for job alerts.
CREATE INDEX IF NOT EXISTS idx_notifications_profile_job_type
  ON public.notifications (profile_id, job_id, type);
