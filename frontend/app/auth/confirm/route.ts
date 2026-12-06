// Where links in Supabase's emails land (password reset, invite).
//
// The reset email template sends
//   /auth/confirm?token_hash=…&type=recovery&next=/reset-password
// and this turns the one-time token into a session, then opens `next`.
// That works in any browser, not only the one that asked for the email.
// A `?code=` link (Supabase's default template) also works, but only in the
// browser that asked for it.
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { confirmDestination, loginPath } from "@/lib/auth/paths";
import { serverSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const LINK_TYPES: EmailOtpType[] = ["recovery", "invite", "magiclink", "email", "signup"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const failed = NextResponse.redirect(new URL(loginPath(null, "link"), request.url));
  if (!LOGIN_ENABLED) return NextResponse.redirect(new URL("/", request.url));

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // A reset or invite link without `next` still ends on the set-a-password page.
  const setsPassword = type === "recovery" || type === "invite";
  const next = confirmDestination(searchParams.get("next") ?? (setsPassword ? "/reset-password" : null));
  const code = searchParams.get("code");
  const supabase = serverSupabase();

  try {
    if (tokenHash && type && LINK_TYPES.includes(type)) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) return NextResponse.redirect(new URL(next, request.url));
    } else if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, request.url));
    }
  } catch {
    // Fall through: the link is treated as expired.
  }
  return failed;
}
