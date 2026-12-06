"use client";

// /reset-password: opened from the reset email (via /auth/confirm, which has
// already signed you in for this one purpose). Choose a new password; other
// devices are then signed out, in case the old password had leaked.
import { useEffect, useRef, useState } from "react";
import { AuthCard, LoginNotSetUp, Notice, PasswordField, SubmitButton, TextLink } from "@/components/auth/AuthParts";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { MIN_PASSWORD_LENGTH, newPasswordMessage, newPasswordProblem } from "@/lib/auth/forms";
import { HOME_PATH } from "@/lib/auth/paths";
import { browserSupabase } from "@/lib/supabase/client";

type Step = "checking" | "expired" | "form" | "done";

export function ResetPasswordForm() {
  if (!LOGIN_ENABLED) return <LoginNotSetUp />;
  return <ResetPassword />;
}

function ResetPassword() {
  const [step, setStep] = useState<Step>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string | null; confirm?: string | null }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    // getUser asks Supabase, so an expired or used link shows up here.
    browserSupabase()
      .auth.getUser()
      .then(({ data, error }) => {
        if (!cancelled) setStep(!error && data.user ? "form" : "expired");
      })
      .catch(() => {
        if (!cancelled) setStep("expired");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (step !== "done") return;
    const timer = setTimeout(() => window.location.assign(HOME_PATH), 1500);
    return () => clearTimeout(timer);
  }, [step]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = newPasswordProblem(password, confirm);
    setErrors(found ? { [found.field]: found.message } : {});
    if (found) return (found.field === "password" ? passwordRef : confirmRef).current?.focus();

    setBusy(true);
    setProblem(null);
    try {
      const supabase = browserSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setProblem(newPasswordMessage(error));
        setBusy(false);
        return;
      }
      await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);
      setStep("done");
    } catch {
      setProblem(newPasswordMessage({ status: 0 }));
      setBusy(false);
    }
  }

  if (step === "checking") {
    return (
      <AuthCard title="Reset your password">
        <p role="status" className="text-sm text-fog">
          Checking your link…
        </p>
      </AuthCard>
    );
  }

  if (step === "expired") {
    return (
      <AuthCard
        title="This link has expired"
        blurb="Reset links work once and only for a short time. Ask for a new one and use the newest email."
        footer={<TextLink href="/login">Back to sign in</TextLink>}
      >
        <a href="/forgot-password" className="btn-primary w-full py-2.5">
          Send a new link
        </a>
      </AuthCard>
    );
  }

  if (step === "done") {
    return (
      <AuthCard title="Password changed">
        <Notice tone="success">Your new password is set, and other devices were signed out. Opening your dashboard…</Notice>
        <a href={HOME_PATH} className="btn-primary w-full py-2.5">
          Open dashboard
        </a>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" blurb="You'll use it the next time you sign in.">
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <form onSubmit={submit} noValidate className="space-y-4">
        <PasswordField
          ref={passwordRef}
          id="new-password"
          label="New password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters. A short sentence is easy to remember and hard to guess.`}
          disabled={busy}
          required
        />
        <PasswordField
          ref={confirmRef}
          id="confirm-password"
          label="Type it again"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={errors.confirm}
          disabled={busy}
          required
        />
        <SubmitButton busy={busy} busyLabel="Saving…">
          Save new password
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
