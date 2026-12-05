import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  BOARD_COLUMNS,
  fromDateTimeInput,
  groupByColumn,
  needsFollowUp,
  nextStepIsSoon,
  nextStepLabel,
  toDateTimeInput,
} from "./applicationStatus";

const item = (id: string, status: string, updated_at: string | null = null) => ({ id, status, updated_at });

describe("board columns", () => {
  it("cover every status exactly once", () => {
    const covered = BOARD_COLUMNS.flatMap((column) => column.statuses);
    expect([...covered].sort()).toEqual([...APPLICATION_STATUSES].sort());
    expect(new Set(covered).size).toBe(covered.length);
  });

  it("groups by column, newest update first, closed takes rejected and withdrawn", () => {
    const groups = groupByColumn([
      item("a", "applied", "2026-12-01T10:00:00Z"),
      item("b", "applied", "2026-12-03T10:00:00Z"),
      item("c", "rejected"),
      item("d", "withdrawn", "2026-12-02T10:00:00Z"),
      item("e", "interview"),
    ]);
    expect(groups.applied.map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(groups.closed.map((entry) => entry.id)).toEqual(["d", "c"]);
    expect(groups.interview.map((entry) => entry.id)).toEqual(["e"]);
    expect(groups.saved).toEqual([]);
    expect(groups.offer).toEqual([]);
  });

  it("puts an unknown status in Applied instead of dropping it", () => {
    expect(groupByColumn([item("x", "ghosted")]).applied.map((entry) => entry.id)).toEqual(["x"]);
  });
});

describe("board reminders", () => {
  // Local-time dates, so the tests pass in any time zone.
  const now = new Date(2026, 11, 3, 9, 0); // Thu 3 Dec 2026, 9:00 AM
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  it("asks for a follow-up after a quiet week at applied", () => {
    expect(needsFollowUp({ status: "applied", applied_at: daysAgo(8), updated_at: daysAgo(8) }, now)).toBe(true);
    expect(needsFollowUp({ status: "applied", applied_at: daysAgo(7), updated_at: null }, now)).toBe(true);
  });

  it("does not ask too early, after a recent change, or past the applied stage", () => {
    expect(needsFollowUp({ status: "applied", applied_at: daysAgo(3), updated_at: daysAgo(3) }, now)).toBe(false);
    expect(needsFollowUp({ status: "applied", applied_at: daysAgo(10), updated_at: daysAgo(2) }, now)).toBe(false);
    expect(needsFollowUp({ status: "interview", applied_at: daysAgo(10), updated_at: daysAgo(10) }, now)).toBe(false);
    expect(needsFollowUp({ status: "applied", applied_at: null, updated_at: null }, now)).toBe(false);
    expect(needsFollowUp({ status: "applied", applied_at: "not a date", updated_at: null }, now)).toBe(false);
  });

  it("labels upcoming steps and hides past or missing ones", () => {
    expect(nextStepLabel(new Date(2026, 11, 3, 15, 0).toISOString(), now)).toBe("Today, 3:00\u00a0PM");
    expect(nextStepLabel(new Date(2026, 11, 4, 10, 30).toISOString(), now)).toBe("Tomorrow, 10:30\u00a0AM");
    expect(nextStepLabel(new Date(2026, 11, 7, 0, 5).toISOString(), now)).toBe("Mon 7 Dec, 12:05\u00a0AM");
    expect(nextStepLabel(new Date(2026, 11, 2, 15, 0).toISOString(), now)).toBeNull();
    expect(nextStepLabel(null, now)).toBeNull();
    expect(nextStepLabel("garbage", now)).toBeNull();
  });

  it("marks steps within two days as soon", () => {
    expect(nextStepIsSoon(new Date(2026, 11, 4, 9, 0).toISOString(), now)).toBe(true);
    expect(nextStepIsSoon(new Date(2026, 11, 6, 9, 0).toISOString(), now)).toBe(false);
    expect(nextStepIsSoon(new Date(2026, 11, 2, 9, 0).toISOString(), now)).toBe(false);
  });

  it("round-trips the datetime-local value in local time", () => {
    const iso = new Date(2026, 11, 4, 15, 30).toISOString();
    expect(toDateTimeInput(iso)).toBe("2026-12-04T15:30");
    expect(fromDateTimeInput("2026-12-04T15:30")).toBe(iso);
    expect(toDateTimeInput(null)).toBe("");
    expect(fromDateTimeInput("")).toBeNull();
  });
});
