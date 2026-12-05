-- 003_application_next_step.sql — date of an application's next step.
--
-- Lets the tracker remember when an interview, test or call is scheduled.
-- The dashboard shows it on the board card, and the email digest lists
-- steps coming up in the next three days. NULL means nothing is scheduled.
-- Additive and idempotent: safe to re-run. Until it is applied, the app
-- keeps working and simply hides the date field.

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS next_step_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_applications_next_step_at
  ON public.applications (next_step_at)
  WHERE next_step_at IS NOT NULL;
