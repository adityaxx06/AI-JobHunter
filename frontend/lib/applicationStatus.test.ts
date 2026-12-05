import { describe, expect, it } from "vitest";
import { APPLICATION_STATUSES, BOARD_COLUMNS, groupByColumn } from "./applicationStatus";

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
