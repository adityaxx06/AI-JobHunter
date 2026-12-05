import { describe, expect, it } from "vitest";
import type { RunEntry } from "@/types/runs";
import { emailLabel, runState, runSummary, runTimeLabel, scheduledSlotBefore } from "./runs";

// Local-time dates, so the tests pass in any time zone.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

function run(started: Date, overrides: Partial<RunEntry> = {}): RunEntry {
  return {
    started_at: started.toISOString(),
    finished_at: started.toISOString(),
    seconds: 90,
    live: true,
    result: "ok",
    failure: "",
    found: 230,
    kept: 180,
    new_jobs: 12,
    email: "sent",
    emailed_jobs: 5,
    emailed_news: 2,
    upcoming: 0,
    follow_ups: 0,
    ...overrides,
  };
}

describe("scheduled slots", () => {
  it("finds the latest 8 AM / 7 PM time at or before a moment", () => {
    expect(scheduledSlotBefore(at(5, 9, 30))).toEqual(at(5, 8));
    expect(scheduledSlotBefore(at(5, 19))).toEqual(at(5, 19));
    expect(scheduledSlotBefore(at(5, 6))).toEqual(at(4, 19));
  });
});

describe("run state", () => {
  it("is none until a scheduled run has been recorded", () => {
    expect(runState([], at(5, 12))).toEqual({ kind: "none" });
    expect(runState([run(at(5, 9), { live: false })], at(5, 12))).toEqual({ kind: "none" });
  });

  it("reports the last scheduled run, late starts included", () => {
    const late = run(at(5, 8, 48));
    expect(runState([late], at(5, 12))).toEqual({ kind: "ok", run: late });
    const failed = run(at(5, 8, 2), { result: "failed", failure: "database unreachable" });
    expect(runState([failed], at(5, 12)).kind).toBe("failed");
  });

  it("ignores dry runs and uses the newest live run", () => {
    const morning = run(at(5, 8, 1));
    const dry = run(at(5, 11), { live: false, result: "failed" });
    expect(runState([dry, morning], at(5, 12))).toEqual({ kind: "ok", run: morning });
  });

  it("calls a run missed two hours after its time", () => {
    const yesterdayEvening = run(at(4, 19, 1));
    expect(runState([yesterdayEvening], at(5, 9, 30)).kind).toBe("ok"); // 8 AM run may still start
    const missed = runState([yesterdayEvening], at(5, 10, 30));
    expect(missed.kind).toBe("missed");
    if (missed.kind === "missed") {
      expect(missed.slot).toEqual(at(5, 8));
      expect(missed.last).toBe(yesterdayEvening);
    }
  });
});

describe("labels", () => {
  it("formats run times relative to today", () => {
    const now = at(5, 12);
    expect(runTimeLabel(at(5, 8, 48).toISOString(), now)).toBe("Today 8:48 AM");
    expect(runTimeLabel(at(4, 19, 0), now)).toBe("Yesterday 7:00 PM");
    expect(runTimeLabel(at(3, 0, 5).toISOString(), now)).toBe("Thu 3 Dec, 12:05 AM");
    expect(runTimeLabel(null, now)).toBe("Unknown time");
  });

  it("summarises a run in plain words", () => {
    expect(runSummary(run(at(5, 8)))).toBe("12 new jobs · email sent");
    expect(runSummary(run(at(5, 8), { new_jobs: 1, email: "not sent (nothing new)" }))).toBe(
      "1 new job · nothing new to email",
    );
    expect(runSummary(run(at(5, 8), { result: "failed", failure: "database unreachable" }))).toBe(
      "database unreachable",
    );
    expect(emailLabel("not sent (EMAIL_ENABLED is not true)")).toBe("not sent (EMAIL_ENABLED is not true)");
  });
});
