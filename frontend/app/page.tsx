// "/" — the public landing page. Signed in (or running without login), its
// button opens the dashboard; otherwise it leads to sign-in.
import { Landing } from "@/components/landing/Landing";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { isSignedIn } from "@/lib/supabase/server";

export default async function Home() {
  const signedIn = LOGIN_ENABLED ? await isSignedIn() : false;
  return <Landing loginEnabled={LOGIN_ENABLED} signedIn={signedIn} />;
}
