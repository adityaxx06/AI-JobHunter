"use client";

// Application detail dialog: status (one-tap pills), notes, the date of the
// next step (once migration 003 is applied), a link to the job and "Remove
// from tracker" (asks first). No autosave — "Save changes" is deliberate.
// Failures keep the dialog open with an honest message.
import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusDot } from "@/components/applications/StatusBadge";
import { CloseIcon } from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES, fromDateTimeInput, statusLabel, toDateTimeInput } from "@/lib/applicationStatus";
import { formatRelativeDate } from "@/lib/format";
import type { ApplicationItem } from "@/types/job";

const NOTES_MAX_LENGTH = 5000;

export function ApplicationModal({
  application,
  saving,
  saveState,
  error,
  supportsNextStep,
  removing,
  onClose,
  onSave,
  onRemove,
}: {
  application: ApplicationItem;
  saving: boolean;
  saveState: "idle" | "saving" | "saved";
  error: string | null;
  /** False until database migration 003 is applied; the date field stays hidden. */
  supportsNextStep: boolean;
  removing: boolean;
  onClose: () => void;
  onSave: (input: { status: string; notes: string | null; next_step_at?: string | null }) => void;
  onRemove: () => void;
}) {
  const [status, setStatus] = useState(application.status);
  const [notes, setNotes] = useState(application.notes ?? "");
  const [notesTouched, setNotesTouched] = useState(false);
  const [nextStep, setNextStep] = useState(toDateTimeInput(application.next_step_at));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const applied = formatRelativeDate(application.applied_at, "Applied");
  const busy = saving || removing;

  useEffect(() => {
    setStatus(application.status);
    setNotes(application.notes ?? "");
    setNotesTouched(false);
    setNextStep(toDateTimeInput(application.next_step_at));
    setConfirmRemove(false);
  }, [application]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const statusDirty = status !== application.status;
  const notesDirty = notesTouched && notes !== (application.notes ?? "");
  const stepDirty = supportsNextStep && nextStep !== toDateTimeInput(application.next_step_at);
  const canSave = (statusDirty || notesDirty || stepDirty) && !busy;
  const notesTooLong = notes.length > NOTES_MAX_LENGTH;

  function handleSave() {
    if (!canSave || notesTooLong) return;
    onSave({
      status,
      notes: notesDirty ? notes : null,
      // Only sent when changed: leaving the key out keeps the stored date.
      ...(stepDirty ? { next_step_at: fromDateTimeInput(nextStep) } : {}),
    });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Application for ${application.title ?? "a role"}`}
    >
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-ink-900 p-5 shadow-pop sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <CompanyAvatar name={application.company ?? application.title} size={40} className="rounded-full" />
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-snug tracking-tight">{application.title ?? "Untitled role"}</h2>
              <p className="mt-0.5 truncate text-sm text-fog">
                {[application.company, applied].filter(Boolean).join(" · ") || "Company not listed"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application details"
            className="rounded-lg p-2 text-fog transition-colors hover:bg-ink-800 hover:text-zinc-100"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <fieldset className="mt-5" disabled={busy}>
          <legend className="mb-2 text-xs font-medium text-fog">Status</legend>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Status">
            {APPLICATION_STATUSES.map((value) => {
              const active = value === status;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStatus(value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-60",
                    active
                      ? "border-accent bg-accent/[0.14] text-zinc-50"
                      : "border-line bg-ink-900 text-fog hover:bg-ink-850 hover:text-zinc-100",
                  )}
                >
                  <StatusDot status={value} />
                  {statusLabel(value)}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-4">
          <label
            htmlFor="application-notes"
            className="mb-2 block text-xs font-medium text-fog"
          >
            Notes
          </label>
          <textarea
            id="application-notes"
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              setNotesTouched(true);
            }}
            disabled={busy}
            rows={4}
            maxLength={NOTES_MAX_LENGTH + 100}
            placeholder="Recruiter contact, interview rounds, follow-ups…"
            className="w-full resize-y rounded-xl border border-line bg-ink-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-fog-dim focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
          />
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className={notesTooLong ? "text-danger" : "text-fog-dim"}>
              {notes.length} / {NOTES_MAX_LENGTH}
            </span>
            {saveState === "saved" && !notesDirty && !statusDirty && !stepDirty ? (
              <span className="text-positive">Saved</span>
            ) : null}
          </div>
        </div>
        {notesTooLong ? (
          <p role="alert" className="mt-1 text-xs text-danger">
            Notes must be {NOTES_MAX_LENGTH} characters or fewer.
          </p>
        ) : null}

        {supportsNextStep ? (
          <div className="mt-4">
            <label htmlFor="application-next-step" className="mb-2 block text-xs font-medium text-fog">
              Next step <span className="font-normal text-fog-dim">(interview, test or call)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="application-next-step"
                type="datetime-local"
                value={nextStep}
                onChange={(event) => setNextStep(event.target.value)}
                disabled={busy}
                className="min-w-0 flex-1 rounded-xl border border-line bg-ink-900 px-3 py-2 text-sm text-zinc-200 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
              />
              {nextStep ? (
                <button
                  type="button"
                  onClick={() => setNextStep("")}
                  disabled={busy}
                  className="btn-ghost px-3 py-2 text-xs"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-fog-dim">Shown on the card. The email reminds you in the 3 days before.</p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 text-xs text-danger">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={handleSave} disabled={!canSave} className="btn-primary flex-1 py-2.5">
            {saving ? "Saving…" : "Save changes"}
          </button>
          <Link href={`/jobs/${application.job_id}`} className="btn-ghost flex-1 py-2.5">
            View job
          </Link>
        </div>

        <div className="mt-4 flex min-h-[32px] flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          {confirmRemove ? (
            <>
              <p className="text-xs text-fog">Remove this job from your tracker? Its notes are deleted too.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRemove(false)}
                  disabled={busy}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  Keep it
                </button>
                <button
                  type="button"
                  onClick={onRemove}
                  disabled={busy}
                  className="rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {removing ? "Removing…" : "Remove"}
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              disabled={busy}
              className="rounded-md text-xs font-medium text-fog transition-colors hover:text-danger disabled:opacity-60"
            >
              Remove from tracker
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
