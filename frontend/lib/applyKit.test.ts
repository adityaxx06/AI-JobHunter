import { describe, expect, it } from "vitest";
import {
  KIT_STORAGE_PREFIX,
  MAX_STORED_KITS,
  PROJECTS_MAX_LENGTH,
  gapsText,
  isInterviewStage,
  kitStorageKey,
  loadKit,
  mergeProjects,
  parseKitResponse,
  pointsText,
  projectsFromResume,
  questionsText,
  saveKit,
  withSignature,
  type KitStore,
} from "@/lib/applyKit";
import type { ApplyKitResponse } from "@/types/applyKit";

const PID = "11111111-1111-1111-1111-111111111111";
const JOB = "22222222-2222-2222-2222-222222222222";

function kit(overrides: Partial<ApplyKitResponse> = {}): ApplyKitResponse {
  return {
    profile_id: PID,
    job_id: JOB,
    generated_at: "2026-12-05T03:18:00Z",
    used_projects: true,
    kit: {
      fit_summary: "I build Python APIs.",
      highlight_skills: ["Python", "FastAPI"],
      gaps: [{ skill: "Django", advice: "Learn the basics." }],
      resume_points: ["Built a job radar with FastAPI."],
      cover_note: "I would like to apply for this role.",
      interview_questions: [{ question: "What is REST?", hint: "Use your FastAPI project." }],
    },
    ...overrides,
  };
}

/** A Storage-like map; `limit` makes setItem throw like a full browser store. */
function memoryStore(limit = Infinity): KitStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (map.size >= limit) throw new Error("QuotaExceededError");
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("apply kit cache", () => {
  it("saves and loads one kit per profile and job", () => {
    const store = memoryStore();
    expect(saveKit(kit(), store)).toBe(true);
    expect(loadKit(PID, JOB, store)).toEqual(kit());
    expect(loadKit(PID, "33333333-3333-3333-3333-333333333333", store)).toBeNull();
    expect(Array.from(store.map.keys())).toEqual([kitStorageKey(PID, JOB)]);
  });

  it("ignores broken or edited entries", () => {
    const store = memoryStore();
    store.setItem(kitStorageKey(PID, JOB), "{not json");
    expect(loadKit(PID, JOB, store)).toBeNull();
    store.setItem(kitStorageKey(PID, JOB), JSON.stringify({ ...kit(), job_id: "other" }));
    expect(loadKit(PID, JOB, store)).toBeNull();
    store.setItem(kitStorageKey(PID, JOB), JSON.stringify({ ...kit(), kit: { fit_summary: "" } }));
    expect(loadKit(PID, JOB, store)).toBeNull();
    expect(loadKit(PID, JOB, null)).toBeNull();
  });

  it("cleans every field of a kit", () => {
    const parsed = parseKitResponse({
      ...kit(),
      used_projects: "yes",
      kit: {
        fit_summary: "Fit.",
        highlight_skills: ["Python", 3, " "],
        gaps: [{ skill: "Go", advice: "" }, null, { skill: "Rust", advice: "Be upfront." }],
        resume_points: "not a list",
        interview_questions: [{ question: "Why us?" }, { hint: "no question" }],
      },
    });
    expect(parsed?.used_projects).toBe(false);
    expect(parsed?.kit).toEqual({
      fit_summary: "Fit.",
      highlight_skills: ["Python"],
      gaps: [{ skill: "Rust", advice: "Be upfront." }],
      resume_points: [],
      cover_note: "",
      interview_questions: [{ question: "Why us?", hint: "" }],
    });
  });

  it("keeps only the newest kits and survives a full store", () => {
    const store = memoryStore();
    for (let day = 1; day <= MAX_STORED_KITS + 5; day += 1) {
      const jobId = `job-${day}`;
      const stamp = new Date(Date.UTC(2026, 10, 1, 0, 0, day)).toISOString();
      expect(saveKit(kit({ job_id: jobId, generated_at: stamp }), store)).toBe(true);
    }
    const keys = Array.from(store.map.keys());
    expect(keys).toHaveLength(MAX_STORED_KITS);
    expect(keys).not.toContain(`${KIT_STORAGE_PREFIX}${PID}:job-1`);
    expect(keys).toContain(`${KIT_STORAGE_PREFIX}${PID}:job-${MAX_STORED_KITS + 5}`);

    const full = memoryStore(0);
    expect(saveKit(kit(), full)).toBe(false);
    expect(saveKit(kit(), null)).toBe(false);
  });
});

describe("apply kit text", () => {
  it("signs the cover note with the name added in the browser", () => {
    expect(withSignature(" I would like to apply. ", "Test Person")).toBe(
      "I would like to apply.\n\nRegards,\nTest Person",
    );
    expect(withSignature("I would like to apply.", "")).toBe("I would like to apply.");
    expect(withSignature("Thanks,\nTest Person", "test person")).toBe("Thanks,\nTest Person");
    expect(withSignature("", "Test Person")).toBe("");
  });

  it("gives plain text for every Copy button", () => {
    expect(gapsText(kit().kit)).toBe("Django: Learn the basics.");
    expect(pointsText(kit().kit)).toBe("• Built a job radar with FastAPI.");
    expect(questionsText(kit().kit)).toBe("1. What is REST?\n   Hint: Use your FastAPI project.");
  });

  it("opens interview questions at the assessment and interview stages", () => {
    expect(isInterviewStage("assessment")).toBe(true);
    expect(isInterviewStage("interview")).toBe(true);
    expect(isInterviewStage("applied")).toBe(false);
    expect(isInterviewStage(null)).toBe(false);
  });
});

describe("projects from a resume", () => {
  it("lists experience and projects", () => {
    const text = projectsFromResume({
      experience: [
        { title: "Software Intern", organization: "Acme", duration: "Jun to Aug 2025" },
        { title: "  ", organization: "Ignored" },
        { title: "Freelance developer" },
      ],
      projects: ["AI job radar with FastAPI and Gemini", ""],
    });
    expect(text).toBe(
      "Experience\n- Software Intern, Acme (Jun to Aug 2025)\n- Freelance developer\n\nProjects\n- AI job radar with FastAPI and Gemini",
    );
    expect(projectsFromResume({ experience: [], projects: [] })).toBe("");
  });

  it("adds to the box without removing or repeating anything", () => {
    expect(mergeProjects("", "Projects\n- A")).toBe("Projects\n- A");
    expect(mergeProjects("My own notes", "Projects\n- A")).toBe("My own notes\n\nProjects\n- A");
    expect(mergeProjects("My own notes\n\nProjects\n- A", "Projects\n- A")).toBe("My own notes\n\nProjects\n- A");
    expect(mergeProjects("Mine", "x".repeat(PROJECTS_MAX_LENGTH))).toHaveLength(PROJECTS_MAX_LENGTH);
  });
});
