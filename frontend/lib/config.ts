// Frontend-only configuration. Only NEXT_PUBLIC_* values are ever read here,
// which means only the API base URL can reach the browser. Secrets
// (DATABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY) must never appear
// in this file or any NEXT_PUBLIC_* variable.

export const API_BASE_URL: string =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8001";

// The single local profile (supabase/seed.sql). With login off every page
// uses it; with login on, your profile comes from GET /api/me instead
// (lib/session.ts), and this is the profile you link to your account.
// No sensitive personal data is stored here.
export const DEFAULT_PROFILE_ID = "11111111-1111-1111-1111-111111111111";
