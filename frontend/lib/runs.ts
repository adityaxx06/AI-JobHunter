// Run status helpers: was the last scheduled run fine, did it fail, or did it
// not happen at all (laptop off)? Pure functions, so they are easy to test.
import { DIGEST_HOURS } from "@/lib/digest";
import type { RunEntry } from "@/types/runs";

/** How long after a scheduled time a run may still start before it counts as missed. */
export const MISSED_AFTER_MINUTES = 120;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type RunState =
  | { kind: "none" }
  | { kind: "ok" | "failed" | "crashed"; run: RunEntry }
  | { kind: "missed"; slot: Date; last: RunEntry };

function timeOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : time;
}

/** The latest scheduled run time (08:00 / 19:00 local) at or before `at`. */
export function scheduledSlotBefore(at: Date, hours: number[] = DIGEST_HOURS): Date {
  const sorted = [...hours].sort((a, b) => b - a);
  for (let back = 0; back < 3; back++) {
    for (const hour of sorted) {
      const slot = new Date(at.getFullYear(), at.getMonth(), at.getDate() - back, hour, 0, 0, 0);
      if (slot.getTime() <= at.getTime()) return slot;
    }
  }
  return new Date(at.getTime() - DAY_MS);
}

/**
 * State of the scheduled (live) runs. Dry runs are ignored. "missed" means a
 * scheduled time passed more than MISSED_AFTER_MINUTES ago with no run since.
 */
export function runState(runs: RunEntry[], now: Date = new Date()): RunState {
  const live = runs.filter((run) => run.live && timeOf(run.started_at) !== null);
  if (live.length === 0) return { kind: "none" };
  const last = live.reduce((a, b) => ((timeOf(b.started_at) ?? 0) > (timeOf(a.started_at) ?? 0) ? b : a));
  const slot = scheduledSlotBefore(new Date(now.getTime() - MISSED_AFTER_MINUTES * MINUTE_MS));
  // A small allowance: Task Scheduler can start a run a little before the hour.
  if ((timeOf(last.started_at) ?? 0) < slot.getTime() - 5 * MINUTE_MS) return { kind: "missed", slot, last };
  return { kind: last.result, run: last };
}

function clock(date: Date): string {
  const hours = date.getHours();
  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** "Today 8:48 AM", "Yesterday 7:00 PM" or "Thu 3 Dec, 7:00 PM". */
export function runTimeLabel(value: string | Date | null | undefined, now: Date = new Date()): string {
  const time = value instanceof Date ? value.getTime() : timeOf(value);
  if (time === null || Number.isNaN(time)) return "Unknown time";
  const date = new Date(time);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOf(now) - startOf(date)) / DAY_MS);
  if (dayDiff === 0) return `Today ${clock(date)}`;
  if (dayDiff === 1) return `Yesterday ${clock(date)}`;
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}, ${clock(date)}`;
}

/** Short email outcome for people, from the worker's fixed phrases. */
export function emailLabel(email: string): string {
  if (email === "sent") return "email sent";
  if (email === "send failed") return "email failed to send";
  if (email === "not sent (nothing new)") return "nothing new to email";
  if (email === "not sent (dry run)") return "test run, no email";
  return email || "no email";
}

/** "12 new jobs · email sent", or the reason when the run did not finish. */
export function runSummary(run: RunEntry): string {
  if (run.result !== "ok") return run.failure || "The run stopped early; see the log file.";
  const jobs = `${run.new_jobs} new ${run.new_jobs === 1 ? "job" : "jobs"}`;
  return `${jobs} · ${emailLabel(run.email)}`;
}

export const RUN_RESULT_LABELS: Record<RunEntry["result"], string> = {
  ok: "Done",
  failed: "Failed",
  crashed: "Crashed",
};
