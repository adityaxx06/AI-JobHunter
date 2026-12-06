// Which pages need a login, and where to send people after signing in.
// Used by middleware.ts (server) and the login pages (browser).

/** Where you land after signing in when nothing else was asked for. */
export const HOME_PATH = "/dashboard";

const PUBLIC_PATHS = new Set(["/", "/login", "/forgot-password", "/reset-password"]);

/** Pages a signed-in person doesn't need; they go straight to the app. */
const SIGNED_OUT_ONLY = new Set(["/login", "/forgot-password"]);

/** Login pages are never a place to come back to after signing in. */
const NOT_A_DESTINATION = ["/login", "/forgot-password", "/reset-password", "/auth/"];

function stripSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/** Pages anyone can open: the landing page, the login pages and the email link handler. */
export function isPublicPath(pathname: string): boolean {
  const path = stripSlash(pathname);
  return PUBLIC_PATHS.has(path) || path.startsWith("/auth/");
}

export function isSignedOutOnly(pathname: string): boolean {
  return SIGNED_OUT_ONLY.has(stripSlash(pathname));
}

/**
 * A page on this site to go to after signing in, or `fallback`.
 *
 * Only plain paths are accepted ("/jobs?remote=true"). Anything that could
 * leave the site ("https://…", "//evil.example", "/\\evil.example") or loop
 * back into the login pages becomes the fallback, so a crafted
 * /login?next=… link can't send someone elsewhere after they sign in.
 */
export function safeNext(value: string | null | undefined, fallback: string = HOME_PATH): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  // Control characters (tabs, newlines) are dropped by URL parsers and can
  // turn "/\t/evil.example" into "//evil.example".
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let url: URL;
  try {
    url = new URL(raw, "http://same.origin");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://same.origin") return fallback;
  const path = stripSlash(url.pathname);
  if (NOT_A_DESTINATION.some((prefix) => path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`))) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/** After an email link: the reset page is allowed here, and only here. */
export function confirmDestination(value: string | null | undefined): string {
  if (typeof value === "string" && stripSlash(value.trim()) === "/reset-password") return "/reset-password";
  return safeNext(value);
}

export type LoginNotice = "signed-out" | "expired" | "link";

/** /login, remembering where to come back to (and optionally why you're there). */
export function loginPath(next?: string | null, notice?: LoginNotice): string {
  const params = new URLSearchParams();
  const destination = safeNext(next, "");
  if (destination && destination !== HOME_PATH) params.set("next", destination);
  if (notice) params.set("notice", notice);
  const query = params.toString();
  return query ? `/login?${query}` : "/login";
}
