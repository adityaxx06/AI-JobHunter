-- 005_login_owner.sql — login: each profile belongs to one Supabase account.
--
-- Run once in the Supabase SQL editor, after 004. Safe to re-run.
--
-- 1. profiles.user_id points at the Supabase account (auth.users). One account
--    owns at most one profile. If the account is deleted, the link is cleared
--    and the profile and its data stay.
-- 2. Row-level security becomes owner-only. Until now a profile with no owner
--    (user_id NULL) could be read and changed through Supabase's Data API by
--    anyone holding the project's public anon key. With login that key is in
--    the browser, so only the signed-in owner may reach their own rows.
--    Jobs, companies, job sources and hiring news stay public and read-only.
--
-- The backend and the worker connect to Postgres directly (DATABASE_URL) and
-- are not affected by these policies.
--
-- After this, link your profile to your account (README, "Turn on login"):
--   UPDATE public.profiles SET user_id = '<your user id>'
--   WHERE id = '11111111-1111-1111-1111-111111111111';

CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_id_unique
  ON public.profiles (user_id)
  WHERE user_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_user_id_fkey') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users (id) ON DELETE SET NULL;
  END IF;
END
$$;

-- profiles: the owner only
DROP POLICY IF EXISTS profiles_owner_access ON public.profiles;
CREATE POLICY profiles_owner_access ON public.profiles
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Tables that hang off a profile: the owner of that profile only.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profile_skills', 'target_roles', 'target_locations', 'job_matches',
    'saved_jobs', 'applications', 'search_queries', 'notifications'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner_access', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (EXISTS (SELECT 1 FROM public.profiles p
                        WHERE p.id = %I.profile_id AND p.user_id = (SELECT auth.uid())))
         WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p
                             WHERE p.id = %I.profile_id AND p.user_id = (SELECT auth.uid())))',
      t || '_owner_access', t, t, t
    );
  END LOOP;
END
$$;
