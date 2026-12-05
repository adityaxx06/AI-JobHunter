// Apply kit helpers, all local to the browser:
// - the cache: one kit per profile + job in localStorage, so a kit costs one
//   AI call and survives reloads (the API stores nothing);
// - the cover note signature: the name is added here and never sent to the AI;
// - plain text for each Copy button;
// - turning a parsed resume into text for the "Projects & experience" box.
import type { ApplyKit, ApplyKitResponse, KitGap, KitQuestion } from "@/types/applyKit";
import type { ResumeExtraction } from "@/types/job";

export const KIT_STORAGE_PREFIX = "ajh.applyKit.v1:";
export const MAX_STORED_KITS = 40;
/** Same limit as the API (backend PROJECTS_MAX_LENGTH). */
export const PROJECTS_MAX_LENGTH = 6000;

export type KitStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function browserStore(): KitStore | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // storage blocked (private mode, site settings)
  }
}

export function kitStorageKey(profileId: string, jobId: string): string {
  return `${KIT_STORAGE_PREFIX}${profileId}:${jobId}`;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function gaps(value: unknown): KitGap[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ skill: text(item?.skill), advice: text(item?.advice) }))
    .filter((gap) => gap.skill.trim() && gap.advice.trim());
}

function questions(value: unknown): KitQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ question: text(item?.question), hint: text(item?.hint) }))
    .filter((item) => item.question.trim());
}

/** A kit from the API or from storage, with every field checked. Null when unusable. */
export function parseKitResponse(value: unknown): ApplyKitResponse | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const kit = raw.kit as Record<string, unknown> | null | undefined;
  if (typeof raw.profile_id !== "string" || typeof raw.job_id !== "string") return null;
  if (typeof raw.generated_at !== "string" || !kit || typeof kit !== "object") return null;
  const parsed: ApplyKit = {
    fit_summary: text(kit.fit_summary),
    highlight_skills: strings(kit.highlight_skills),
    gaps: gaps(kit.gaps),
    resume_points: strings(kit.resume_points),
    cover_note: text(kit.cover_note),
    interview_questions: questions(kit.interview_questions),
  };
  if (!parsed.fit_summary && !parsed.cover_note && parsed.interview_questions.length === 0) return null;
  return {
    profile_id: raw.profile_id,
    job_id: raw.job_id,
    generated_at: raw.generated_at,
    used_projects: raw.used_projects === true,
    kit: parsed,
  };
}

export function loadKit(
  profileId: string,
  jobId: string,
  store: KitStore | null = browserStore(),
): ApplyKitResponse | null {
  if (!store) return null;
  try {
    const raw = store.getItem(kitStorageKey(profileId, jobId));
    const kit = raw ? parseKitResponse(JSON.parse(raw)) : null;
    return kit && kit.job_id === jobId && kit.profile_id === profileId ? kit : null;
  } catch {
    return null;
  }
}

/** Stored kits, oldest first (unreadable entries count as oldest). */
function storedKits(store: KitStore): { key: string; time: number }[] {
  const found: { key: string; time: number }[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (!key || !key.startsWith(KIT_STORAGE_PREFIX)) continue;
    let time = 0;
    try {
      time = Date.parse(JSON.parse(store.getItem(key) ?? "null")?.generated_at) || 0;
    } catch {
      time = 0;
    }
    found.push({ key, time });
  }
  return found.sort((a, b) => a.time - b.time);
}

function prune(store: KitStore, keep: number): void {
  const kits = storedKits(store);
  for (const { key } of kits.slice(0, Math.max(0, kits.length - keep))) store.removeItem(key);
}

/** Saves a kit; returns false when the browser would not store it (the kit still shows). */
export function saveKit(kit: ApplyKitResponse, store: KitStore | null = browserStore()): boolean {
  if (!store) return false;
  const key = kitStorageKey(kit.profile_id, kit.job_id);
  const value = JSON.stringify(kit);
  for (const keep of [MAX_STORED_KITS - 1, Math.floor(MAX_STORED_KITS / 4)]) {
    try {
      store.removeItem(key);
      prune(store, keep);
      store.setItem(key, value);
      return true;
    } catch {
      // storage full: retry once after dropping more old kits
    }
  }
  return false;
}

/** The cover note with the candidate's name under it (added here, never sent to the AI). */
export function withSignature(note: string, fullName: string | null | undefined): string {
  const body = note.trim();
  const name = (fullName ?? "").trim();
  if (!body || !name) return body;
  if (body.toLowerCase().endsWith(name.toLowerCase())) return body;
  return `${body}\n\nRegards,\n${name}`;
}

export function skillsText(kit: ApplyKit): string {
  return kit.highlight_skills.join(", ");
}

export function gapsText(kit: ApplyKit): string {
  return kit.gaps.map((gap) => `${gap.skill}: ${gap.advice}`).join("\n");
}

export function pointsText(kit: ApplyKit): string {
  return kit.resume_points.map((point) => `• ${point}`).join("\n");
}

export function questionsText(kit: ApplyKit): string {
  return kit.interview_questions
    .map((item, index) => `${index + 1}. ${item.question}${item.hint ? `\n   Hint: ${item.hint}` : ""}`)
    .join("\n\n");
}

/** Interview questions open by themselves once the job reaches these stages. */
export function isInterviewStage(status: string | null | undefined): boolean {
  return status === "assessment" || status === "interview";
}

/** Text for the "Projects & experience" box from a parsed resume ("" when there is none). */
export function projectsFromResume(extraction: Pick<ResumeExtraction, "experience" | "projects">): string {
  const experience = (extraction.experience ?? [])
    .map((item) => {
      const title = item?.title?.trim();
      if (!title) return null;
      const organization = item.organization?.trim();
      const duration = item.duration?.trim();
      return `- ${title}${organization ? `, ${organization}` : ""}${duration ? ` (${duration})` : ""}`;
    })
    .filter((line): line is string => line !== null);
  const projects = strings(extraction.projects).map((project) => `- ${project.trim()}`);
  const lines: string[] = [];
  if (experience.length > 0) lines.push("Experience", ...experience);
  if (projects.length > 0) lines.push(...(lines.length > 0 ? [""] : []), "Projects", ...projects);
  return lines.join("\n").slice(0, PROJECTS_MAX_LENGTH);
}

/** Adds resume text under what is already in the box; never removes the user's text. */
export function mergeProjects(current: string | null | undefined, addition: string): string {
  const base = (current ?? "").trim();
  const extra = addition.trim();
  if (!extra || base.includes(extra)) return base;
  if (!base) return extra.slice(0, PROJECTS_MAX_LENGTH);
  return `${base}\n\n${extra}`.slice(0, Math.max(PROJECTS_MAX_LENGTH, base.length));
}
