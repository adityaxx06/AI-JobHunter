-- 004_profile_projects.sql — your projects and experience, as free text.
--
-- Filled on the Profile page (or from a resume upload). The job page's apply
-- kit uses it to rewrite real projects into resume points for one job, so it
-- never has to invent experience. NULL means nothing has been added yet.
-- Additive and idempotent: safe to re-run. Until it is applied, the app keeps
-- working and simply hides the box and the resume-points section.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS projects_experience TEXT NULL;
