// Supabase in the browser: sign in, sign out, reset the password.
// The session lives in cookies so middleware.ts can see it too.
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOGIN_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/auth/config";

let client: SupabaseClient | null = null;

export function browserSupabase(): SupabaseClient {
  if (!LOGIN_ENABLED) {
    throw new Error("Login isn't set up: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are missing.");
  }
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
