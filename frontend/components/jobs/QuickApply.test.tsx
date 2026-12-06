// Quick apply on the job page: Apply copies the signed cover note, and coming
// back from the job's site asks "Did you apply?". The API and clipboard are
// stubbed; no backend, no network, nothing really opens.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobDetailView } from "./JobDetailView";
import { kitStorageKey } from "@/lib/applyKit";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import type { ApplicationItem, JobDetail } from "@/types/job";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getProfile: vi.fn(async () => ({
    profile: { full_name: "Asha Rao" },
    skills: [],
    target_roles: [],
    target_locations: [],
    supports_projects_experience: true,
  })),
}));

const JOB: JobDetail = {
  id: "91e7f664-6764-4363-932e-a9f6708e115a",
  title: "Backend Developer Intern",
  company: "Acme Labs",
  location: "Remote",
  is_remote: true,
  employment_type: "internship",
  apply_url: "https://jobs.example.com/acme/backend-intern",
  source: "google_jobs",
  salary_min: null,
  salary_max: null,
  salary_currency: null,
  match_score: null,
  trust_score: null,
  recommendation: null,
  strengths: [],
  missing_skills: [],
  reason: null,
  posted_at: null,
  description: "Build APIs.",
  skills: [],
  currency: null,
  intelligence: null,
};

const NOTE = "I would like to join Acme Labs.";
const SIGNED = `${NOTE}\n\nRegards,\nAsha Rao`;

function storeKit() {
  localStorage.setItem(
    kitStorageKey(DEFAULT_PROFILE_ID, JOB.id),
    JSON.stringify({
      profile_id: DEFAULT_PROFILE_ID,
      job_id: JOB.id,
      generated_at: "2026-12-05T09:00:00Z",
      used_projects: false,
      kit: {
        fit_summary: "You fit.",
        highlight_skills: [],
        gaps: [],
        resume_points: [],
        cover_note: NOTE,
        interview_questions: [],
      },
    }),
  );
}

function tracked(status: string): ApplicationItem {
  return {
    id: "app-1",
    job_id: JOB.id,
    title: JOB.title,
    company: JOB.company,
    location: JOB.location,
    is_remote: true,
    employment_type: "internship",
    status,
    applied_at: status === "saved" ? null : "2026-12-05T10:00:00Z",
    notes: null,
    apply_url: JOB.apply_url,
    updated_at: "2026-12-05T10:00:00Z",
  };
}

function renderView(application: ApplicationItem | null = null) {
  const onMarkApplied = vi.fn();
  render(
    <JobDetailView
      job={JOB}
      saved={false}
      savePending={false}
      saveError={null}
      onToggleSave={() => undefined}
      application={application}
      appPending={false}
      appError={null}
      onMarkApplied={onMarkApplied}
    />,
  );
  return onMarkApplied;
}

function clickApply() {
  fireEvent.click(screen.getAllByRole("link", { name: /Apply for Backend Developer Intern/ })[0]);
}

function leaveAndComeBack() {
  act(() => {
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
  });
}

const stayOnPage = (event: Event) => event.preventDefault();
let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  document.addEventListener("click", stayOnPage);
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  document.removeEventListener("click", stayOnPage);
  localStorage.clear();
});

describe("Quick apply", () => {
  it("copies the signed cover note, asks once you're back, and Yes tracks it", async () => {
    storeKit();
    const onMarkApplied = renderView();
    await screen.findByText("Apply copies your cover note first.");
    await waitFor(() => expect(screen.getByText(/Regards, Asha Rao/)).toBeTruthy());

    clickApply();
    expect(writeText).toHaveBeenCalledWith(SIGNED);
    expect(screen.queryByText("Did you apply?")).toBeNull();

    leaveAndComeBack();
    expect(await screen.findAllByText("Did you apply?")).toHaveLength(2); // side panel + phone bar
    expect(await screen.findByText(/Your cover note is copied/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Yes, I applied" })[0]);
    expect(onMarkApplied).toHaveBeenCalledTimes(1);
  });

  it("Not yet puts the Apply button back and saves nothing", async () => {
    storeKit();
    const onMarkApplied = renderView();
    await waitFor(() => expect(screen.getByText(/Regards, Asha Rao/)).toBeTruthy());
    clickApply();
    leaveAndComeBack();
    await screen.findAllByText("Did you apply?");

    fireEvent.click(screen.getAllByRole("button", { name: "Not yet" })[0]);
    expect(screen.queryByText("Did you apply?")).toBeNull();
    expect(screen.getAllByRole("link", { name: /Apply for/ })).toHaveLength(2);
    expect(onMarkApplied).not.toHaveBeenCalled();
  });

  it("without a kit it copies nothing but still asks", async () => {
    renderView();
    expect(screen.queryByText("Apply copies your cover note first.")).toBeNull();
    clickApply();
    expect(writeText).not.toHaveBeenCalled();
    leaveAndComeBack();
    expect(await screen.findAllByText("Did you apply?")).toHaveLength(2);
    expect(screen.queryByText(/cover note is copied|Couldn't copy/)).toBeNull();
  });

  it("asks for a job that's only Saved on the board", async () => {
    renderView(tracked("saved"));
    clickApply();
    leaveAndComeBack();
    expect(await screen.findAllByText("Did you apply?")).toHaveLength(2);
  });

  it("never asks again once it's tracked as applied", async () => {
    storeKit();
    renderView(tracked("interview"));
    await waitFor(() => expect(screen.getByText(/Regards, Asha Rao/)).toBeTruthy());
    clickApply();
    expect(writeText).toHaveBeenCalledWith(SIGNED);
    leaveAndComeBack();
    await act(async () => undefined);
    expect(screen.queryByText("Did you apply?")).toBeNull();
  });
});
