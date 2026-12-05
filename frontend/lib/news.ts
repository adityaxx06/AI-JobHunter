// Pure helpers for hiring-news display (labels, dates, timeline groups).
import type { NewsItem, OpportunityType } from "@/types/news";

export const NEWS_TYPES: { value: OpportunityType; label: string; plural: string }[] = [
  { value: "internship", label: "Internship", plural: "Internships" },
  { value: "fresher_hiring", label: "Fresher hiring", plural: "Fresher hiring" },
  { value: "hiring_challenge", label: "Hiring challenge", plural: "Challenges" },
  { value: "other", label: "Hiring news", plural: "Other" },
];

export function newsTypeLabel(type: string | null | undefined): string {
  return NEWS_TYPES.find((entry) => entry.value === type)?.label ?? "Hiring news";
}

/** When the story happened: its publish date, else when we first saw it. */
export function storyTime(item: Pick<NewsItem, "published_at" | "first_seen_at">): number | null {
  for (const value of [item.published_at, item.first_seen_at]) {
    const time = value ? Date.parse(value) : NaN;
    if (Number.isFinite(time)) return time;
  }
  return null;
}

const EMOJI = new RegExp("[\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}]", "gu");
const HASHTAG = /(^|\s)#[\w-]+/g;
const EDGE_JUNK = /^[\s|•·:\-–—]+|[\s|•·:\-–—]+$/g;

// Kept upper-case when an all-caps headline is converted to title case.
const ACRONYMS = new Set([
  "AI", "ML", "IT", "HR", "UI", "UX", "API", "AWS", "GCP", "SDE", "SWE", "LLM", "NLP", "IBM", "TCS", "HCL",
  "LTI", "EY", "KPMG", "PWC", "SAP", "GE", "BTECH", "MCA", "BCA", "MBA", "CSE", "ECE", "CEO", "USA", "UK", "IIT", "NIT",
]);

/** "GOOGLE IS HIRING | STUDENT RESEARCHER" -> "Google Is Hiring | Student Researcher". Mixed case is left alone. */
export function unshout(text: string): string {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length < 8) return text;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  if (upper / letters.length < 0.8) return text;
  return text.replace(/[A-Za-z][A-Za-z'’]*/g, (word) =>
    ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
  );
}

function firstSentence(text: string, max = 110): string {
  const sentence = text.split(/(?<=[.!?])\s/)[0].trim();
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}

/**
 * Readable headline for display: drops emoji and hashtags that social-media
 * titles carry. When almost nothing is left (a title made of hashtags), uses
 * the AI summary's first sentence, else "<Company> hiring update".
 */
export function displayTitle(item: Pick<NewsItem, "title" | "summary" | "company">): string {
  const cleaned = (item.title ?? "")
    .replace(EMOJI, " ")
    .replace(HASHTAG, " ")
    .replace(/\s{2,}/g, " ")
    .replace(EDGE_JUNK, "")
    .trim();
  if (cleaned.split(" ").filter((word) => /[A-Za-z]/.test(word)).length >= 3) return unshout(cleaned);
  const summary = (item.summary ?? "").trim();
  if (summary) return firstSentence(summary);
  if (item.company) return `${item.company} hiring update`;
  return cleaned || (item.title ?? "Hiring update");
}

const EMPTY_VALUES = new Set(["unknown", "not specified", "not mentioned", "not available", "n/a", "na", "none", "null", "-", "—"]);

/** The value, unless it is blank or a placeholder like "Unknown" / "Not specified". */
export function meaningful(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return text && !EMPTY_VALUES.has(text.toLowerCase().replace(/\.$/, "")) ? text : null;
}

/** "www.livemint.com" -> "livemint.com". */
export function cleanDomain(domain: string | null | undefined): string | null {
  const value = (domain ?? "").trim().toLowerCase().replace(/^www\./, "");
  return value || null;
}

export type RecencyLabel = "Today" | "Yesterday" | "This week" | "Earlier";

function startOfDay(time: number): number {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function recencyLabel(time: number | null, now: Date = new Date()): RecencyLabel {
  if (time === null) return "Earlier";
  const days = Math.round((startOfDay(now.getTime()) - startOfDay(time)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return "Earlier";
}

/** Groups items (keeping their order) under Today / Yesterday / This week / Earlier; empty groups are dropped. */
export function groupByRecency<T extends Pick<NewsItem, "published_at" | "first_seen_at">>(
  items: T[],
  now: Date = new Date(),
): { label: RecencyLabel; items: T[] }[] {
  const order: RecencyLabel[] = ["Today", "Yesterday", "This week", "Earlier"];
  const buckets = new Map<RecencyLabel, T[]>(order.map((label) => [label, []]));
  for (const item of items) buckets.get(recencyLabel(storyTime(item), now))!.push(item);
  return order.filter((label) => buckets.get(label)!.length > 0).map((label) => ({ label, items: buckets.get(label)! }));
}

/** Short relative time: "just now", "3h ago", "2d ago", or a date. */
export function timeAgo(time: number | null, now: number = Date.now()): string | null {
  if (time === null) return null;
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(time).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
