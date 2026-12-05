import { describe, expect, it } from "vitest";
import { isHeadingLine, parseDescription } from "./description";

describe("isHeadingLine", () => {
  it("accepts short title-case labels and colon labels", () => {
    expect(isHeadingLine("Key Responsibilities")).toBe(true);
    expect(isHeadingLine("Required Qualifications:")).toBe(true);
    expect(isHeadingLine("What you'll do:")).toBe(true);
    expect(isHeadingLine("ABOUT THE ROLE")).toBe(true);
  });

  it("rejects sentences, facts and long lines", () => {
    expect(isHeadingLine("This is a paid internship.")).toBe(false);
    expect(isHeadingLine("Location: Pune")).toBe(false);
    expect(isHeadingLine("we are hiring backend interns")).toBe(false);
    expect(isHeadingLine("A".repeat(61))).toBe(false);
  });

  it("only accepts colon labels inside a running paragraph", () => {
    expect(isHeadingLine("Key Responsibilities", true)).toBe(false);
    expect(isHeadingLine("Requirements:", true)).toBe(true);
  });
});

describe("parseDescription", () => {
  it("returns nothing for empty text", () => {
    expect(parseDescription(null)).toEqual([]);
    expect(parseDescription("   \n ")).toEqual([]);
  });

  it("splits headings, bullet lists and paragraphs", () => {
    const text = [
      "Role Overview",
      "",
      "We are seeking a Backend Intern.",
      "",
      "Key Responsibilities",
      "",
      "- Write clean Python code.",
      "- Debug issues.",
      "",
      "This is a paid internship.",
    ].join("\n");
    expect(parseDescription(text)).toEqual([
      { type: "heading", text: "Role Overview" },
      { type: "paragraph", text: "We are seeking a Backend Intern." },
      { type: "heading", text: "Key Responsibilities" },
      { type: "list", ordered: false, items: ["Write clean Python code.", "Debug issues."] },
      { type: "paragraph", text: "This is a paid internship." },
    ]);
  });

  it("handles headings and bullets without blank lines, numbered lists and markdown", () => {
    const text = "Intro line here.\nRequirements:\n1. Python\n2) SQL\n## Perks\n• **Remote** work";
    expect(parseDescription(text)).toEqual([
      { type: "paragraph", text: "Intro line here." },
      { type: "heading", text: "Requirements" },
      { type: "list", ordered: true, items: ["Python", "SQL"] },
      { type: "heading", text: "Perks" },
      { type: "list", ordered: false, items: ["Remote work"] },
    ]);
  });

  it("keeps a lone final short line as text and multi-line facts together", () => {
    expect(parseDescription("Stipend: 15000\nDuration: 6 months\n\nApply Today")).toEqual([
      { type: "paragraph", text: "Stipend: 15000\nDuration: 6 months" },
      { type: "paragraph", text: "Apply Today" },
    ]);
  });
});
