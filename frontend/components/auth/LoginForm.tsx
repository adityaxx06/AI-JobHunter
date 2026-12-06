"use client";

// /login: email + password. Sign-ups are off (owner only), so there is no
// "create account" link. A failed sign-in never says which half was wrong.
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { AuthCard, LoginNotSetUp, Notice, PasswordField, SubmitButton, TextField, TextLink } from "@/components/auth/AuthParts";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { emailProblem, loginNotice, passwordProblem, signInMessage } from "@/lib/auth/forms";
import { safeNext } from "@/lib/auth/paths";
import { browserSupabase } from "@/lib/supabase/client";

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const notice = loginNotice(params.get("notice"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (!LOGIN_ENABLED) return <LoginNotSetUp />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = { email: emailProblem(email), password: passwordProblem(password) };
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    setBusy(true);
    setProblem(null);
    try {
      const { error } = await browserSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setProblem(signInMessage(error));
        setPassword("");
        setBusy(false);
        passwordRef.current?.focus();
        return;
      }
      // A full page load, so the app starts fresh with the new session.
      window.location.assign(next);
    } catch {
      setProblem(signInMessage({ status: 0 }));
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Sign in"
      blurb="Welcome back. Sign in to see today's matches."
      footer={<TextLink href="/">Back to home</TextLink>}
    >
      {problem ? (
        <Notice tone="error">{problem}</Notice>
      ) : notice ? (
        <Notice tone={notice.tone}>{notice.text}</Notice>
      ) : null}
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField
          ref={emailRef}
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
          disabled={busy}
          required
        />
        <PasswordField
          ref={passwordRef}
          id="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          disabled={busy}
          required
          aside={
            <a href="/forgot-password" className="text-xs font-medium text-accent-soft underline-offset-4 hover:underline">
              Forgot password?
            </a>
          }
        />
        <SubmitButton busy={busy} busyLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
