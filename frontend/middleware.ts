// Runs before every page request.
//
// With login on it keeps the Supabase session fresh (refreshing the access
// token in the cookies when it's close to expiring) and guards the app:
// a signed-out visitor asking for an app page goes to /login and comes back
// afterwards; a signed-in person asking for /login goes to the app.
// With login off it does nothing.
//
// This is the website's door only. The API checks every request's token on
// its own (backend/app/core/auth.py), and the database's row-level security
// covers anyone using the public key directly.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/auth/config";
import { isPublicPath, isSignedOutOnly, loginPath, safeNext } from "@/lib/auth/paths";

export async function middleware(request: NextRequest) {
  if (!LOGIN_ENABLED) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        // Refreshed tokens go to the page being rendered and back to the browser.
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // getClaims verifies the token (signature and expiry), unlike getSession,
  // which only reads the cookie. Nothing may run between creating the client
  // and this call, or a refresh could be lost.
  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    signedIn = !error && Boolean(data?.claims?.sub);
  } catch {
    signedIn = false;
  }

  const { pathname, search, searchParams } = request.nextUrl;
  if (!signedIn && !isPublicPath(pathname)) {
    return redirectTo(request, response, loginPath(`${pathname}${search}`));
  }
  if (signedIn && isSignedOutOnly(pathname)) {
    return redirectTo(request, response, safeNext(searchParams.get("next")));
  }
  return response;
}

/** A redirect that keeps any cookies (and no-cache headers) set above. */
function redirectTo(request: NextRequest, from: NextResponse, path: string): NextResponse {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}

export const config = {
  // Everything except Next's own files and images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
