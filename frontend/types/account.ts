// GET /api/me (backend/app/schemas/me.py).
export interface MeResponse {
  /** False when the API runs with AUTH_ENABLED off: it isn't checking logins. */
  auth_enabled: boolean;
  user_id: string | null;
  email: string | null;
  /** Null until the profile is linked to the account (README, "Turn on login"). */
  profile_id: string | null;
}
