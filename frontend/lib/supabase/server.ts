// Supabase on the server (server components and route handlers), reading
// the session from the request's cookies. Make a new one per request.
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/auth/config";

export function serverSupabase(): SupabaseClient {
  const store = cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server components can't set cookies; middleware.ts keeps the session fresh.
        }
      },
    },
  });
}

/** True when the request carries a valid session (verified, not just read). */
export async function isSignedIn(): Promise<boolean> {
  try {
    const { data, error } = await serverSupabase().auth.getClaims();
    return !error && Boolean(data?.claims?.sub);
  } catch {
    return false;
  }
}
