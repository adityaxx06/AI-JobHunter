"use client";

// One application on the board: company, role (links to the job), the next
// step's date, a "Follow up" tag after a quiet week at Applied, when it was
// applied, a notes preview, a "Move to" menu and a button for notes.
// The menu is a native select, so it works with the keyboard and screen
// readers without extra code. Missing job data degrades gracefully.
import Link from "next/link";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { CalendarIcon, ChevronDownIcon, ClockIcon, PencilIcon } from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import {
  APPLICATION_STATUSES,
  FOLLOW_UP_AFTER_DAYS,
  needsFollowUp,
  nextStepIsSoon,
  nextStepLabel,
  statusLabel,
} from "@/lib/applicationStatus";
import { formatRelativeDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ApplicationItem } from "@/types/job";

export function BoardCard({
  application,
  showStatus,
  moving,
  onMove,
  onOpen,
}: {
  application: ApplicationItem;
  /** Show the exact status (for columns that hold more than one). */
  showStatus: boolean;
  moving: boolean;
  onMove: (status: string) => void;
  onOpen: () => void;
}) {
  const title = application.title ?? "Untitled role";
  const applied = formatRelativeDate(application.applied_at, "Applied");
  const notes = application.notes?.trim();
  const step = nextStepLabel(application.next_step_at);
  const stepSoon = nextStepIsSoon(application.next_step_at);
  const followUp = needsFollowUp(application);

  return (
    <article className={cn("card p-3.5 transition-opacity", moving && "opacity-60")} aria-busy={moving}>
      <div className="flex items-start gap-2.5">
        <CompanyAvatar name={application.company ?? title} size={30} className="rounded-full" />
        <div className="min-w-0 flex-1">
          <Link
            href={`/jobs/${application.job_id}`}
            className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-50 hover:text-accent-soft"
          >
            {title}
          </Link>
          <p className="mt-0.5 truncate text-xs text-fog">{application.company ?? "Company not listed"}</p>
        </div>
      </div>

      {showStatus ? <StatusBadge status={application.status} className="mt-2.5" /> : null}
      {step || followUp ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {step ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                stepSoon ? "bg-accent/[0.14] text-accent-soft" : "bg-ink-850 text-fog",
              )}
            >
              <CalendarIcon size={12} />
              <span className="sr-only">Next step:</span>
              {step}
            </span>
          ) : null}
          {followUp ? (
            <span
              className="inline-flex items-center gap-1 rounded-md border border-caution/40 px-1.5 py-0.5 text-[11px] font-medium text-caution"
              title={`No update for ${FOLLOW_UP_AFTER_DAYS}+ days. A short, polite follow-up email can help.`}
            >
              <ClockIcon size={12} />
              Follow up
            </span>
          ) : null}
        </div>
      ) : null}
      {notes ? <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-fog">{notes}</p> : null}

      <div className="mt-3 flex items-center gap-1.5">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Move {title} to</span>
          {/* Always reads "Move to…"; picking a stage moves the card. */}
          <select
            value=""
            onChange={(event) => {
              if (event.target.value) onMove(event.target.value);
            }}
            disabled={moving}
            className="w-full appearance-none truncate rounded-lg border border-line bg-ink-900 py-1 pl-2 pr-6 text-xs font-medium text-zinc-200 hover:bg-ink-850 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
          >
            <option value="" disabled>
              {moving ? "Moving…" : "Move to…"}
            </option>
            {APPLICATION_STATUSES.filter((value) => value !== application.status).map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
          <ChevronDownIcon size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-fog" />
        </label>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Notes and details for ${title}`}
          title="Notes and details"
          className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border border-line text-fog transition-colors hover:bg-ink-850 hover:text-zinc-100"
        >
          <PencilIcon size={13} />
        </button>
      </div>
      {applied ? <p className="mt-2 text-[11px] text-fog-dim">{applied}</p> : null}
    </article>
  );
}
