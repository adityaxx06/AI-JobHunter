"use client";

// Building blocks shared by the sign-in, forgot-password and reset pages.
import Link from "next/link";
import { forwardRef, useState } from "react";
import { AlertIcon, CheckIcon, EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export const INPUT =
  "w-full rounded-xl border border-line bg-ink-900 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-fog-dim focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60 aria-[invalid=true]:border-danger/60";
const LABEL = "mb-1.5 block text-xs font-medium text-fog";

export function AuthCard({
  title,
  blurb,
  children,
  footer,
}: {
  title: string;
  blurb?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <>
      <div className="card p-6 sm:p-7">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-50">{title}</h1>
        {blurb ? <p className="mt-1.5 text-sm text-fog">{blurb}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
      {footer ? <div className="mt-4 text-center text-sm text-fog">{footer}</div> : null}
    </>
  );
}

/** A message above the form. Errors are announced at once; notes politely. */
export function Notice({ tone, children }: { tone: "info" | "error" | "success"; children: React.ReactNode }) {
  const Icon = tone === "error" ? AlertIcon : CheckIcon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
        tone === "error" && "border-danger/30 bg-danger/[0.07] text-zinc-100",
        tone === "info" && "border-line bg-ink-850 text-zinc-200",
        tone === "success" && "border-positive/30 bg-positive/[0.07] text-zinc-100",
      )}
    >
      <span className={cn("mt-px shrink-0", tone === "error" ? "text-danger" : tone === "success" ? "text-positive" : "text-fog")}>
        <Icon size={15} />
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function FieldHint({ id, error, hint }: { id: string; error?: string | null; hint?: string }) {
  if (error) {
    return (
      <p id={id} className="mt-1.5 text-xs text-danger">
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={id} className="mt-1.5 text-xs text-fog-dim">
      {hint}
    </p>
  ) : null;
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  aside?: React.ReactNode;
};

export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField(
  { id, label, error, hint, aside, className, ...input },
  ref,
) {
  const describedBy = error || hint ? `${id}-hint` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        {aside}
      </div>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(INPUT, className)}
        {...input}
      />
      <FieldHint id={`${id}-hint`} error={error} hint={hint} />
    </div>
  );
});

/** Password box with a show/hide switch. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<InputProps, "type">>(function PasswordField(
  { id, label, error, hint, aside, className, ...input },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const describedBy = error || hint ? `${id}-hint` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(INPUT, "pr-11", className)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-fog-dim transition-colors hover:text-zinc-100"
        >
          {visible ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
        </button>
      </div>
      <FieldHint id={`${id}-hint`} error={error} hint={hint} />
    </div>
  );
});

export function SubmitButton({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <button type="submit" className="btn-primary w-full py-2.5" disabled={busy} aria-disabled={busy}>
      {busy ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent-ink/30 border-t-accent-ink" aria-hidden />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-medium text-accent-soft underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

/** Shown on the sign-in pages when this copy runs without login. */
export function LoginNotSetUp() {
  return (
    <AuthCard
      title="Login isn't set up here"
      blurb="This copy of AI-JobHunter runs without login, so the dashboard is open to anyone who can reach it."
      footer={<TextLink href="/">Back to home</TextLink>}
    >
      <p className="text-sm text-fog">
        To turn login on, follow “Turn on login” in the README. Until then you can go straight in.
      </p>
      <Link href="/dashboard" className="btn-primary mt-5 w-full py-2.5">
        Open dashboard
      </Link>
    </AuthCard>
  );
}
