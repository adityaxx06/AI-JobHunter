"use client";

// Wraps the app pages. With login off it renders them as before.
//
// With login on (middleware.ts has already made sure there is a session):
// 1. hands the API client a way to get the current access token, and what to
//    do when the API answers 401 (sign out here, then open /login);
// 2. asks the API who you are (GET /api/me) and which profile is yours,
//    before any page loads data;
// 3. if the account has no profile linked yet, explains the one-line fix;
// 4. warns if the API itself isn't checking logins (AUTH_ENABLED off).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertIcon, CopyIcon, SparkIcon } from "@/components/ui/icons";
import { getMe } from "@/lib/api";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { loginPath, type LoginNotice } from "@/lib/auth/paths";
import { copyToClipboard } from "@/lib/clipboard";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import { setActiveProfileId, setSignedOutHandler, setTokenSource } from "@/lib/session";
import { browserSupabase } from "@/lib/supabase/client";

interface Account {
  email: string | null;
  signOut: () => void;
}

const AccountContext = createContext<Account | null>(null);

/** The signed-in account, or null when login is off. */
export function useAccount(): Account | null {
  return useContext(AccountContext);
}

export function AccountGate({ children }: { children: React.ReactNode }) {
  if (!LOGIN_ENABLED) return <>{children}</>;
  return <SignedInGate>{children}</SignedInGate>;
}

type GateState =
  | { kind: "checking" }
  | { kind: "ready"; email: string | null; apiOpen: boolean }
  | { kind: "unlinked"; email: string | null; userId: string | null }
  | { kind: "failed"; message: string };

function currentPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function SignedInGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GateState>({ kind: "checking" });
  const [attempt, setAttempt] = useState(0);
  const leaving = useRef(false);

  const leave = useCallback((notice: LoginNotice, keepPlace: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    const supabase = browserSupabase();
    const target = loginPath(keepPlace ? currentPath() : null, notice);
    // "local" clears this browser's session even when Supabase can't be reached.
    void supabase.auth
      .signOut({ scope: "local" })
      .catch(() => undefined)
      .finally(() => window.location.assign(target));
  }, []);

  const signOut = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const supabase = browserSupabase();
    void supabase.auth
      .signOut()
      .catch(() => supabase.auth.signOut({ scope: "local" }))
      .catch(() => undefined)
      .finally(() => window.location.assign(loginPath(null, "signed-out")));
  }, []);

  // Must run before the /api/me request below (effects run in order).
  useEffect(() => {
    const supabase = browserSupabase();
    setTokenSource(async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    });
    setSignedOutHandler(() => leave("expired", true));
    // Signed out in another tab, or the refresh token stopped working.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !leaving.current) {
        leaving.current = true;
        window.location.assign(loginPath(currentPath(), "signed-out"));
      }
    });
    return () => {
      data.subscription.unsubscribe();
      setTokenSource(null);
      setSignedOutHandler(null);
    };
  }, [leave]);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "checking" });
    getMe()
      .then((me) => {
        if (cancelled) return;
        if (me.auth_enabled && !me.profile_id) {
          setState({ kind: "unlinked", email: me.email, userId: me.user_id });
          return;
        }
        // With the API's login off it can't say whose profile this is: use the local one.
        setActiveProfileId(me.auth_enabled ? me.profile_id : DEFAULT_PROFILE_ID);
        setState({ kind: "ready", email: me.email, apiOpen: !me.auth_enabled });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "Something went wrong.";
        setState({ kind: "failed", message });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => setAttempt((value) => value + 1);

  if (state.kind === "checking") return <GateScreen busy title="Opening your workspace…" />;

  if (state.kind === "failed") {
    return (
      <GateScreen title="Couldn't open your workspace" icon="alert">
        <p className="text-sm text-fog">{state.message}</p>
        <p className="mt-1 text-sm text-fog">If the API was just started, give it a few seconds.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-primary" onClick={retry}>
            Try again
          </button>
          <button type="button" className="btn-ghost" onClick={signOut}>
            Sign out
          </button>
        </div>
      </GateScreen>
    );
  }

  if (state.kind === "unlinked") {
    return <UnlinkedScreen email={state.email} userId={state.userId} onRetry={retry} onSignOut={signOut} />;
  }

  return (
    <AccountContext.Provider value={{ email: state.email, signOut }}>
      {children}
      {state.apiOpen && <ApiOpenWarning />}
    </AccountContext.Provider>
  );
}

function GateScreen({
  title,
  busy = false,
  icon = "brand",
  children,
}: {
  title: string;
  busy?: boolean;
  icon?: "brand" | "alert";
  children?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md text-center" role={busy ? "status" : undefined} aria-live="polite">
        <span
          className={
            icon === "alert"
              ? "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-danger/10 text-danger"
              : "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-ink"
          }
        >
          {icon === "alert" ? <AlertIcon size={20} /> : <SparkIcon size={20} className={busy ? "animate-pulse" : undefined} />}
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50">{title}</h1>
        {children ? <div className="mt-2">{children}</div> : null}
      </div>
    </main>
  );
}

function UnlinkedScreen({
  email,
  userId,
  onRetry,
  onSignOut,
}: {
  email: string | null;
  userId: string | null;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const sql = `UPDATE public.profiles SET user_id = '${userId ?? "<your user id>"}'\nWHERE id = '${DEFAULT_PROFILE_ID}';`;

  async function copy() {
    setCopied(await copyToClipboard(sql));
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="card w-full max-w-lg p-6 sm:p-7">
        <p className="eyebrow">One step left</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-50">Link your profile to this account</h1>
        <p className="mt-2 text-sm text-fog">
          You're signed in{email ? ` as ${email}` : ""}, but no profile belongs to this account yet. Run this once in
          the Supabase SQL editor (after migration 005), then try again.
        </p>
        <div className="relative mt-4">
          <pre className="overflow-x-auto rounded-xl border border-line bg-ink-850 p-3 pr-12 text-xs leading-relaxed text-zinc-200">
            {sql}
          </pre>
          <button
            type="button"
            onClick={copy}
            aria-label="Copy the SQL"
            title="Copy"
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg text-fog transition-colors hover:bg-ink-800 hover:text-zinc-100"
          >
            <CopyIcon size={15} />
          </button>
        </div>
        <p className="mt-2 min-h-[1.25rem] text-xs text-fog" aria-live="polite">
          {copied ? "Copied." : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={onRetry}>
            I've run it, try again
          </button>
          <button type="button" className="btn-ghost" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>
    </main>
  );
}

function ApiOpenWarning() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl border border-danger/40 bg-ink-900 p-4 shadow-pop"
    >
      <span className="mt-0.5 text-danger">
        <AlertIcon size={18} />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-zinc-50">The API isn't checking logins</p>
        <p className="mt-0.5 text-fog">
          This website asks for a login, but the API runs with AUTH_ENABLED off, so anyone who finds its address can
          read your data. Set AUTH_ENABLED=true for the API and restart it.
        </p>
      </div>
      <button type="button" onClick={() => setHidden(true)} className="text-xs font-medium text-fog hover:text-zinc-100">
        Hide
      </button>
    </div>
  );
}
