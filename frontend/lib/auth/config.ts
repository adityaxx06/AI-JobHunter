// Login settings for the website.
//
// Login is on when both public Supabase values are set (frontend/.env.local
// locally, or the host's environment once deployed). Both are public by
// design: the anon (or "publishable") key can only do what the database's
// row-level security allows. The service role key never belongs here.
//
// Next.js copies NEXT_PUBLIC_* values into the browser bundle at build time,
// so each one has to be read by its full literal name.

export const SUPABASE_URL: string = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
export const SUPABASE_ANON_KEY: string = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

/** True when the website asks people to sign in. */
export const LOGIN_ENABLED: boolean = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
