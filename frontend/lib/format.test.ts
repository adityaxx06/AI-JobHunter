// Pure formatting tests for dates, job types and salaries (no DOM, no network, deterministic).
import { describe, expect, it } from "vitest";
import { formatPostedDate, formatRelativeDate } from "./format";

function isoDaysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

describe("formatPostedDate", () => {
  it("formats valid dates and rejects null/invalid", () => {
    expect(formatPostedDate("2026-09-20T10:00:00Z")).toContain("2026");
    expect(formatPostedDate(null)).toBeNull();
    expect(formatPostedDate("")).toBeNull();
    expect(formatPostedDate("not-a-date")).toBeNull();
  });
});

describe("formatRelativeDate", () => {
  it("labels today/yesterday/recent days", () => {
    expect(formatRelativeDate(new Date().toISOString(), "Posted")).toBe("Posted today");
    expect(formatRelativeDate(isoDaysAgo(1), "Posted")).toBe("Posted yesterday");
    expect(formatRelativeDate(isoDaysAgo(3), "Posted")).toBe("Posted 3 days ago");
  });

  it("falls back to the calendar date for old postings", () => {
    const label = formatRelativeDate(isoDaysAgo(90), "Posted");
    expect(label).toContain("Posted");
    expect(label).not.toContain("days ago");
  });

  it("is null-safe for freshness display", () => {
    expect(formatRelativeDate(null, "Posted")).toBeNull();
    expect(formatRelativeDate("garbage", "Posted")).toBeNull();
  });
});

describe("formatEmploymentType", () => {
  it("turns API vocabulary into readable labels", async () => {
    const { formatEmploymentType } = await import("./format");
    expect(formatEmploymentType("full_time")).toBe("Full-time");
    expect(formatEmploymentType("FULLTIME")).toBe("Full-time");
    expect(formatEmploymentType("Part-time")).toBe("Part-time");
    expect(formatEmploymentType("internship")).toBe("Internship");
    expect(formatEmploymentType("contractor")).toBe("Contract");
    expect(formatEmploymentType("  ")).toBeNull();
    expect(formatEmploymentType(null)).toBeNull();
  });
});

describe("formatSalary", () => {
  it("shows rupees from one lakh up in lakhs, exactly", async () => {
    const { formatSalary } = await import("./format");
    expect(formatSalary(450000, 700000, "INR")).toBe("₹4.5L–₹7L");
    expect(formatSalary(1234000, null, "INR")).toBe("₹12.34L+");
    expect(formatSalary(100000, 100000, "INR")).toBe("₹1L");
  });

  it("keeps thousands as k and odd amounts in full", async () => {
    const { formatSalary } = await import("./format");
    expect(formatSalary(15000, 25000, "INR")).toBe("₹15k–₹25k");
    expect(formatSalary(null, 1234567, "INR")).toBe("Up to ₹12,34,567");
    expect(formatSalary(85000, null, "USD")).toBe("$85k+");
    expect(formatSalary(1234567, null, "USD")).toBe("$1,234,567+");
    expect(formatSalary(450000, null, "USD")).toBe("$450k+");
  });

  it("never invents an amount", async () => {
    const { formatSalary } = await import("./format");
    expect(formatSalary(null, null, "INR")).toBeNull();
    expect(formatSalary(0, 0, null)).toBeNull();
  });
});
