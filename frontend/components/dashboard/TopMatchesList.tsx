"use client";

// Top matches as a compact list: company initials, role, company/location,
// match score. Hovering (or focusing) a row tints it and reveals Save /
// Details / Apply; on touch screens the actions are always visible. Phones
// give the title two lines and keep only Save (the row itself opens the job).
import Link from "next/link";
import { useApplicationStatus } from "@/components/applications/ApplicationStatusContext";
import { Widget, WidgetEmpty, WidgetLink } from "@/components/dashboard/Widget";
import { SaveButton } from "@/components/jobs/JobActions";
import { useSavedJobs } from "@/components/saved/SavedJobsContext";
import { ArrowRightIcon, ExternalIcon } from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import { selectNeedsAttention } from "@/lib/needsAttention";
import { cn } from "@/lib/utils";
import type { RankedJob } from "@/types/job";

const STATUS_LABEL: Record<string, string> = {
  saved: "Saved",
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function TopMatchesList({
  jobs,
  rankedJobs,
  failed,
}: {
  jobs: RankedJob[];
  rankedJobs: RankedJob[];
  failed: boolean;
}) {
  const { savedIds, pendingId, toggleSave } = useSavedJobs();
  const { statusByJobId } = useApplicationStatus();
  const waiting = selectNeedsAttention(rankedJobs, savedIds, statusByJobId, Number.MAX_SAFE_INTEGER).length;

  return (
    <Widget
      id="top-matches"
      title="Top matches"
      sub={
        waiting > 0
          ? `${waiting} strong ${waiting === 1 ? "match" : "matches"} not saved or tracked yet`
          : "Your strongest current matches"
      }
      footer={jobs.length > 0 ? <WidgetLink href="/jobs?sort=match">All matches</WidgetLink> : undefined}
      bodyClassName="-mx-2"
    >
      {failed ? (
        <div className="px-2">
          <WidgetEmpty>Matches couldn&apos;t load right now. The rest of the dashboard still works; try again later.</WidgetEmpty>
        </div>
      ) : jobs.length === 0 ? (
        <div className="px-2">
          <WidgetEmpty>No strong matches yet. New jobs arrive with every email digest and are scored against your profile.</WidgetEmpty>
        </div>
      ) : (
        <ul className="space-y-0.5">
          {jobs.map((job) => {
            const status = statusByJobId.get(job.job_id);
            const saved = savedIds.has(job.job_id);
            const tag = status && status !== "saved" ? STATUS_LABEL[status] : saved ? "Saved" : null;
            return (
              <li
                key={job.job_id}
                className="group relative flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-accent/[0.08] focus-within:bg-accent/[0.08]"
              >
                <CompanyAvatar name={job.company ?? job.title} size={40} className="rounded-full" />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/jobs/${job.job_id}`}
                    className="text-sm font-semibold text-zinc-100 outline-none after:absolute after:inset-0 after:rounded-xl max-sm:line-clamp-2 max-sm:leading-snug sm:block sm:truncate"
                  >
                    {job.title ?? "Untitled role"}
                  </Link>
                  <p className="truncate text-xs text-fog">
                    {[job.company, job.is_remote ? "Remote" : job.location].filter(Boolean).join(" · ") || "Company not listed"}
                  </p>
                </div>

                {/* Hover actions (always shown on touch screens) */}
                <div className="relative z-10 flex items-center gap-1 lg:hidden lg:group-focus-within:flex lg:group-hover:flex">
                  <SaveButton
                    saved={saved}
                    pending={pendingId === job.job_id}
                    onToggle={() => toggleSave(job.job_id)}
                    title={job.title}
                    compact
                  />
                  {job.apply_url ? (
                    <a
                      href={job.apply_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Apply for ${job.title ?? "this role"} (opens in a new tab)`}
                      title="Apply (opens in a new tab)"
                      className="hidden h-[34px] w-[34px] items-center justify-center rounded-lg border border-line bg-ink-900 text-fog transition-colors hover:text-zinc-100 sm:flex"
                    >
                      <ExternalIcon size={14} />
                    </a>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1 lg:group-focus-within:hidden lg:group-hover:hidden">
                  <span className="text-sm font-semibold tabular-nums text-zinc-50">{job.match_score}%</span>
                  {tag ? (
                    <span className="rounded bg-ink-800 px-1.5 py-px text-[10px] font-medium text-fog">{tag}</span>
                  ) : (
                    <span className="text-[10px] text-fog-dim">match</span>
                  )}
                </div>
                <ArrowRightIcon size={14} className={cn("hidden shrink-0 text-fog-dim", "lg:group-hover:block lg:group-focus-within:block")} />
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}
