// The signed-in session as the API client sees it: which profile is yours,
// how to get a fresh access token, and what to do when the API says the
// login is no longer valid.
//
// Kept free of Supabase so lib/api.ts stays testable. The account gate
// (components/auth/AccountGate.tsx) fills these in after sign-in; with login
// off nothing is set and the API client works exactly as before.
import { DEFAULT_PROFILE_ID } from "@/lib/config";

type TokenSource = () => Promise<string | null>;

let profileId: string = DEFAULT_PROFILE_ID;
let tokenSource: TokenSource | null = null;
let signedOutHandler: (() => void) | null = null;

/** Your profile: the one linked to your account, or the single local profile. */
export function activeProfileId(): string {
  return profileId;
}

export function setActiveProfileId(id: string | null | undefined): void {
  profileId = id || DEFAULT_PROFILE_ID;
}

export function setTokenSource(source: TokenSource | null): void {
  tokenSource = source;
}

export function hasTokenSource(): boolean {
  return tokenSource !== null;
}

/** The current access token (refreshed by Supabase when it's close to expiring), or null. */
export async function accessToken(): Promise<string | null> {
  if (!tokenSource) return null;
  try {
    return (await tokenSource()) || null;
  } catch {
    return null;
  }
}

export function setSignedOutHandler(handler: (() => void) | null): void {
  signedOutHandler = handler;
}

/** The API answered 401: the session is gone or no longer accepted. */
export function reportSignedOut(): void {
  signedOutHandler?.();
}
