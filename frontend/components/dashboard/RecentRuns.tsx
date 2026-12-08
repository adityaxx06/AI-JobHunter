"use client";

// Run status: a "Last run" line for the sidebar card and a "Recent runs"
// widget for the dashboard. Data comes from the worker's run history (its file
// on the same computer, so a failed run still shows while the database is
// down, plus the run_history table for a hosted API). Every state has
// a word next to its colour dot (never colour alone).
import Link from "next/link";
import { useState } from "react";
import { WidgetEmpty, Widget } from "@/components/dashboard/Widget";
import { Skeleton } from "@/components/ui/Skeleton";
import { useRunHistory } from "@/hooks/useRunHistory";
import { nextDigestLabel } from "@/lib/digest";
import { RUN_RESULT_LABELS, runState, runSummary, runTimeLabel } from "@/lib/runs";
import { cn } from "@/lib/utils";
import type { RunEntry } from "@/types/runs";

const DOT: Record<RunEntry["result"] | "missed", string> = {
  ok: "bg-positive",
  failed: "bg-danger",
  crashed: "bg-danger",
  missed: "bg-caution",
};

function Dot({ tone, className }: { tone: keyof typeof DOT; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", DOT[tone], className)} />;
}

/** Sidebar line under "Next email digest". Renders nothing until there is something to say. */
export function LastRunStatus({ onNavigate }: { onNavigate?: () => void }) {
  const history = useRunHistory();
  if (history.status !== "ready") return null;
  const state = runState(history.runs);
  if (state.kind === "none") return null;

  const tone = state.kind;
  const headline =
    state.kind === "missed"
      ? `Missed run · ${runTimeLabel(state.slot)}`
      :`${state.kind === "ok" ? "Last run" : RUN_RESULT_LABELS[state.kind]} · ${runTimeLabel(state.run.started_at)}`;
  const detail =
    state.kind === "missed"
      ? `Last run ${runTimeLabel(state.last.started_at)}. Was the laptop off?`
      : runSummary(state.run);

  return (
    <Link
      href="/dashboard#recent-runs"
      onClick={onNavigate}
      className="mt-2 block rounded-lg border-t border-line-soft pt-2 transition-colors hover:text-zinc-50"
    >
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-fog">
        <Dot tone={tone} />
        <span className="truncate">{headline}</span>
      </span>
      <span
        className={cn(
          "mt-0.5 line-clamp-2 block text-xs leading-snug",
          state.kind === "failed" || state.kind === "crashed" ? "text-danger" : "text-fog",
        )}
      >
        {detail}
      </span>
    </Link>
  );
}

/** Runs a phone shows before "Show all". */
const PHONE_RUNS = 3;

/** Dashboard widget: the last 7 runs, newest first (the first 3 on phones until asked). */
export function RecentRuns({ className }: { className?: string }) {
  const history = useRunHistory();
  const [showAll, setShowAll] = useState(false);
  const state = runState(history.runs);
  const runs = history.runs.slice(0, 7);

  return (
    <Widget
      id="recent-runs"
      title="Recent runs"
      sub="The scheduled 8 AM and 7 PM searches, newest first"
      className={className}
      action={
        state.kind === "missed" ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-caution/40 px-2 py-0.5 text-xs font-medium text-caution">
            <Dot tone="missed" />
            Missed {runTimeLabel(state.slot)}
          </span>
        ) : null
      }
    >
      {history.status === "loading" ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      ) : history.status === "error" ? (
        <WidgetEmpty>Run history couldn&apos;t load. Make sure the API is running, then refresh.</WidgetEmpty>
      ) : runs.length === 0 ? (
        <WidgetEmpty>
          No runs recorded yet. The next scheduled run ({nextDigestLabel(new Date())}) will show up here.
        </WidgetEmpty>
      ) : (
        <>
          <ul id="recent-runs-list" className="divide-y divide-line-soft">
            {runs.map((run, index) => (
              <li
                key={`${run.started_at}-${index}`}
                className={cn(
                  "flex-wrap items-center gap-x-4 gap-y-1 py-2.5",
                  index >= PHONE_RUNS && !showAll ? "hidden sm:flex" : "flex",
                )}
              >
                <span className="flex w-20 shrink-0 items-center gap-2 text-sm font-medium text-zinc-100">
                  <Dot tone={run.result} />
                  {RUN_RESULT_LABELS[run.result]}
                </span>
                <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-zinc-200 sm:w-56">
                  {runTimeLabel(run.started_at)}
                  {!run.live ? (
                    <span className="whitespace-nowrap rounded bg-ink-850 px-1.5 py-px text-[10px] font-medium text-fog">Test run</span>
                  ) : null}
                </span>
                <span className={cn("min-w-0 flex-1 basis-56 text-sm", run.result === "ok" ? "text-fog" : "text-danger")}>
                  {runSummary(run)}
                  {/* Phones: the count runs on in the same line, so every row wraps alike. */}
                  {run.result === "ok" ? (
                    <span className="text-xs tabular-nums text-fog-dim sm:hidden"> · {run.found} found</span>
                  ) : null}
                </span>
                {run.result === "ok" ? (
                  <span className="hidden shrink-0 text-xs tabular-nums text-fog-dim sm:inline">{run.found} found</span>
                ) : null}
              </li>
            ))}
          </ul>
          {runs.length > PHONE_RUNS ? (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              aria-expanded={showAll}
              aria-controls="recent-runs-list"
              className="mt-1 w-full rounded-lg py-2 text-[13px] font-semibold text-accent-soft transition-colors hover:bg-ink-850 sm:hidden"
            >
              {showAll ? "Show fewer" : `Show all ${runs.length} runs`}
            </button>
          ) : null}
        </>
      )}
    </Widget>
  );
}
