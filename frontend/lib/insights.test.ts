import { describe, expect, it } from "vitest";
import {
  countOf,
  formatDay,
  locationHref,
  locationLabel,
  niceStep,
  niceTicks,
  periodDelta,
  xLabelIndexes,
} from "./insights";

describe("niceTicks", () => {
  it("rounds the top up to a clean value", () => {
    expect(niceTicks(47)).toEqual([0, 20, 40, 60]);
    expect(niceTicks(10)).toEqual([0, 5, 10]);
    expect(niceTicks(250)).toEqual([0, 100, 200, 300]);
  });

  it("keeps whole-number steps and a non-empty axis for tiny or empty data", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(2)).toEqual([0, 1, 2]);
    expect(niceStep(0)).toBe(1);
    expect(niceStep(0.4)).toBe(1);
  });
});

describe("periodDelta", () => {
  it("reports direction and signed change", () => {
    expect(periodDelta(47, 25)).toEqual({ change: 22, direction: "up" });
    expect(periodDelta(3, 9)).toEqual({ change: -6, direction: "down" });
    expect(periodDelta(4, 4)).toEqual({ change: 0, direction: "flat" });
  });
});

describe("xLabelIndexes", () => {
  it("always labels the newest day and spaces the rest evenly", () => {
    expect(xLabelIndexes(30, 6)).toEqual([4, 9, 14, 19, 24, 29]);
    expect(xLabelIndexes(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(xLabelIndexes(0, 5)).toEqual([]);
  });
});

describe("formatDay", () => {
  it("formats the API's India-time date without shifting it", () => {
    expect(formatDay("2026-12-04")).toBe("4 Dec");
    expect(formatDay("2026-12-04", true)).toMatch(/Fri/);
    expect(formatDay("not-a-date")).toBe("not-a-date");
  });
});

describe("location helpers", () => {
  it("labels and links location buckets", () => {
    expect(locationLabel("India")).toBe("Anywhere in India");
    expect(locationLabel("Hyderabad")).toBe("Hyderabad");
    expect(locationHref("Remote")).toBe("/jobs?remote=remote");
    expect(locationHref("Navi Mumbai")).toBe("/jobs?location=Navi%20Mumbai");
  });

  it("countOf reads a named count or 0", () => {
    expect(countOf([{ name: "APPLY", count: 12 }], "APPLY")).toBe(12);
    expect(countOf([], "AVOID")).toBe(0);
    expect(countOf(undefined, "AVOID")).toBe(0);
  });
});
