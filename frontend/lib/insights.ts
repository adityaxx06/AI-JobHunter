// Pure helpers for the dashboard insight widgets (no React, unit-tested).
import type { NamedCount } from "@/types/insights";

/** A "nice" step (1, 2, 2.5, 5 × 10^n) at or above `raw`, never below 1 (counts are whole). */
export function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const base = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return Math.max(1, Math.ceil(nice * base));
}

/** Y-axis ticks from 0 to a clean top value that covers `max` (about `target` steps). */
export function niceTicks(max: number, target = 3): number[] {
  const step = niceStep(Math.max(max, 1) / target);
  const top = Math.max(step, Math.ceil(Math.max(max, 0) / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return ticks;
}

export interface PeriodDelta {
  change: number;
  direction: "up" | "down" | "flat";
}

/** Change from the previous period to this one. */
export function periodDelta(current: number, previous: number): PeriodDelta {
  const change = current - previous;
  return { change, direction: change > 0 ? "up" : change < 0 ? "down" : "flat" };
}

/**
 * Which x positions get a date label: evenly spaced, counted back from the
 * newest day so "today" is always labelled. Returned oldest first.
 */
export function xLabelIndexes(count: number, maxLabels: number): number[] {
  if (count <= 0) return [];
  const step = Math.max(1, Math.ceil(count / Math.max(1, maxLabels)));
  const indexes: number[] = [];
  for (let index = count - 1; index >= 0; index -= step) indexes.push(index);
  return indexes.reverse();
}

/** "4 Dec" (or "Thu, 4 Dec" with weekday) for an ISO date such as "2026-12-04". */
export function formatDay(isoDate: string, withWeekday = false): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC", // the API already gives the India-time day
    day: "numeric",
    month: "short",
    ...(withWeekday ? { weekday: "short" } : {}),
  }).format(date);
}

/** Display name for a location bucket ("India" alone means no city was given). */
export function locationLabel(name: string): string {
  return name.trim().toLowerCase() === "india" ? "Anywhere in India" : name;
}

/** Jobs-page link showing the jobs behind a location bucket. */
export function locationHref(name: string): string {
  return name === "Remote" ? "/jobs?remote=remote" : `/jobs?location=${encodeURIComponent(name)}`;
}

/** Count for one name in a NamedCount list (0 when absent). */
export function countOf(list: NamedCount[] | undefined, name: string): number {
  return list?.find((entry) => entry.name === name)?.count ?? 0;
}
