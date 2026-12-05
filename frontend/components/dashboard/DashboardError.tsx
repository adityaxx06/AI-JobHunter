"use client";

// Dashboard error state with a working retry (router.refresh re-runs the
// server fetch below it). Never surfaces backend internals.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertIcon, RefreshIcon } from "@/components/ui/icons";

export function DashboardError({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  async function handleRetry() {
    if (onRetry) {
      setRetrying(true);
      try {
        await onRetry();
      } finally {
        setRetrying(false);
      }
      return;
    }
    setRetrying(true);
    router.refresh();
    setTimeout(() => setRetrying(false), 1500);
  }

  return (
    <div role="alert" className="card flex flex-col items-center px-6 py-12 text-center">
      <span
        aria-hidden="true"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-danger"
      >
        <AlertIcon size={18} />
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-tight">Can&apos;t reach the AI-JobHunter API</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog">
        The backend isn&apos;t responding right now. Start it with <code className="rounded bg-ink-850 px-1.5 py-0.5 text-xs">start_dashboard.ps1</code>, then try again.
      </p>
      <button type="button" onClick={handleRetry} disabled={retrying} className="btn-primary mt-5 disabled:opacity-60">
        <RefreshIcon size={15} className={retrying ? "animate-spin" : undefined} />
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
