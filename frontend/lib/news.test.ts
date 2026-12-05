import { describe, expect, it } from "vitest";
import { cleanDomain, displayTitle, groupByRecency, meaningful, newsTypeLabel, recencyLabel, storyTime, timeAgo } from "@/lib/news";

const NOW = new Date(2026, 11, 4, 15, 0, 0); // 4 Dec 2026, 3 PM local

function at(daysAgo: number, hour = 10): string {
  return new Date(2026, 11, 4 - daysAgo, hour, 0, 0).toISOString();
}

describe("news helpers", () => {
  it("labels opportunity types, falling back for unknown ones", () => {
    expect(newsTypeLabel("internship")).toBe("Internship");
    expect(newsTypeLabel("hiring_challenge")).toBe("Hiring challenge");
    expect(newsTypeLabel(null)).toBe("Hiring news");
    expect(newsTypeLabel("something_new")).toBe("Hiring news");
  });

  it("uses the publish date, then first-seen, then nothing", () => {
    expect(storyTime({ published_at: at(1), first_seen_at: at(0) })).toBe(Date.parse(at(1)));
    expect(storyTime({ published_at: null, first_seen_at: at(0) })).toBe(Date.parse(at(0)));
    expect(storyTime({ published_at: "not a date", first_seen_at: null })).toBeNull();
  });

  it("buckets by calendar day", () => {
    expect(recencyLabel(Date.parse(at(0, 1)), NOW)).toBe("Today");
    expect(recencyLabel(Date.parse(at(1, 23)), NOW)).toBe("Yesterday");
    expect(recencyLabel(Date.parse(at(6)), NOW)).toBe("This week");
    expect(recencyLabel(Date.parse(at(7)), NOW)).toBe("Earlier");
    expect(recencyLabel(null, NOW)).toBe("Earlier");
  });

  it("groups in order, keeps item order and drops empty groups", () => {
    const items = [
      { id: "a", published_at: at(0), first_seen_at: null },
      { id: "b", published_at: at(3), first_seen_at: null },
      { id: "c", published_at: null, first_seen_at: at(0, 9) },
      { id: "d", published_at: null, first_seen_at: null },
    ];
    const groups = groupByRecency(items, NOW);
    expect(groups.map((group) => group.label)).toEqual(["Today", "This week", "Earlier"]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["a", "c"]);
    expect(groups[2].items.map((item) => item.id)).toEqual(["d"]);
  });

  it("formats short relative times", () => {
    const now = NOW.getTime();
    expect(timeAgo(null, now)).toBeNull();
    expect(timeAgo(now - 20_000, now)).toBe("just now");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5m ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(timeAgo(now - 2 * 86_400_000, now)).toBe("2d ago");
  });

  it("cleans social-media titles for display", () => {
    expect(displayTitle({ title: "🚀 Tech Mahindra is Hiring! | Multiple Job Opportunities", summary: null, company: null })).toBe(
      "Tech Mahindra is Hiring! | Multiple Job Opportunities",
    );
    expect(
      displayTitle({
        title: "#cognizant #cognizantcareers #freshersjobs #itjobs",
        summary: "Cognizant is hiring 2026 graduates for GenC roles. Apply online.",
        company: "Cognizant",
      }),
    ).toBe("Cognizant is hiring 2026 graduates for GenC roles.");
    expect(displayTitle({ title: "#hiring #jobs", summary: null, company: "Wipro" })).toBe("Wipro hiring update");
    expect(displayTitle({ title: "🚨 GOOGLE IS HIRING | STUDENT RESEARCHER", summary: null, company: null })).toBe(
      "Google Is Hiring | Student Researcher",
    );
    expect(displayTitle({ title: "IBM AND TCS OPEN AI INTERNSHIPS", summary: null, company: null })).toBe(
      "IBM And TCS Open AI Internships",
    );
    expect(displayTitle({ title: "Flipkart opens 2027 internship drive for engineers", summary: null, company: null })).toBe(
      "Flipkart opens 2027 internship drive for engineers",
    );
  });

  it("drops placeholder values like Unknown or Not specified", () => {
    expect(meaningful("Unknown")).toBeNull();
    expect(meaningful(" not specified. ")).toBeNull();
    expect(meaningful("N/A")).toBeNull();
    expect(meaningful("")).toBeNull();
    expect(meaningful(null)).toBeNull();
    expect(meaningful("2027 batch")).toBe("2027 batch");
  });

  it("strips www from source domains", () => {
    expect(cleanDomain("www.LiveMint.com")).toBe("livemint.com");
    expect(cleanDomain("  ")).toBeNull();
  });
});
