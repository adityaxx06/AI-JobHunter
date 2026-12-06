"use client";

// /forgot-password: Supabase emails a one-time link to /auth/confirm, which
// opens /reset-password. The answer is the same whether or not the email has
// an account, so this page can't be used to find out who has one.
import { useRef, useState } from "react";
import { AuthCard, LoginNotSetUp, Notice, SubmitButton, TextField, TextLink } from "@/components/auth/AuthParts";
import { MailIcon } from "@/components/ui/icons";
import { LOGIN_ENABLED } from "@/lib/auth/config";
import { RESET_LINK_SENT, emailProblem, resetRequestMessage } from "@/lib/auth/forms";
import { browserSupabase } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  if (!LOGIN_ENABLED) return <LoginNotSetUp />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = emailProblem(email);
    setError(found);
    if (found) return emailRef.current?.focus();

    setBusy(true);
    setProblem(null);
    try {
      const { error: failure } = await browserSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
      });
      const message = resetRequestMessage(failure);
      if (message) setProblem(message);
      else setSent(true);
    } catch {
      setProblem(resetRequestMessage({ status: 0 }));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard title="Check your email" footer={<TextLink href="/login">Back to sign in</TextLink>}>
        <div role="status" className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/[0.16] text-accent-soft">
            <MailIcon size={18} />
          </span>
          <p className="text-sm text-zinc-200">{RESET_LINK_SENT}</p>
        </div>
        <p className="mt-4 text-sm text-fog">No email? Check spam, or try again in a few minutes.</p>
        <button
          type="button"
          className="btn-ghost mt-5 w-full py-2.5"
          onClick={() => {
            setSent(false);
            setEmail("");
          }}
        >
          Use a different email
        </button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      blurb="Enter the email you sign in with and we'll send a link to choose a new password."
      footer={<TextLink href="/login">Back to sign in</TextLink>}
    >
      {problem ? <Notice tone="error">{problem}</Notice> : null}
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
          error={error}
          disabled={busy}
          required
        />
        <SubmitButton busy={busy} busyLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
