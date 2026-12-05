// Projects & experience: free text the apply kit turns into resume points for
// one job. The page shows this card only after migration 004 adds the column.
import { useState } from "react";
import { ApiError, patchProfile } from "@/lib/api";
import { PROJECTS_MAX_LENGTH } from "@/lib/applyKit";
import { cn } from "@/lib/utils";
import type { ProfileScalar } from "@/types/job";
import { BTN_PRIMARY, FieldError, INPUT, LABEL, Section } from "./common";
import type { SaveState } from "./ProfileSaveState";

const PLACEHOLDER = [
  "One project or job per line, with what you built and the tools you used. For example:",
  "",
  "Job radar (personal project): a FastAPI and Next.js app that finds jobs every day and scores them with Gemini.",
  "Web developer intern, Example Labs (Jun to Aug 2025): built REST APIs in Spring Boot and a React admin page.",
].join("\n");

export function ProfileProjects({
  profile,
  onSaved,
  onSaveState,
  className,
}: {
  profile: ProfileScalar;
  onSaved: (next: ProfileScalar) => void;
  onSaveState: (state: SaveState) => void;
  className?: string;
}) {
  const saved = profile.projects_experience ?? "";
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = value.trim() !== saved.trim();

  async function save() {
    setBusy(true);
    setError(null);
    onSaveState({ kind: "saving", label: "Saving projects…" });
    try {
      const next = await patchProfile(undefined, { projects_experience: value.trim() || null });
      onSaved(next);
      setValue(next.projects_experience ?? "");
      onSaveState({ kind: "saved", label: "Projects saved." });
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 409
          ? "The database needs migration 004 before projects can be saved."
          : "Could not save. Check the API and try again.",
      );
      onSaveState({ kind: "error", label: "Projects save failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      className={className}
      title="Projects & experience"
      blurb="Your real projects, internships and work. Used only when you prepare an application, to write resume points for that job."
      action={
        <button type="button" className={BTN_PRIMARY} disabled={busy || !dirty} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
      }
    >
      <label className={LABEL} htmlFor="profile-projects">
        Projects and experience
      </label>
      <textarea
        id="profile-projects"
        className={cn(INPUT, "min-h-[11rem] resize-y leading-relaxed")}
        rows={7}
        value={value}
        disabled={busy}
        maxLength={PROJECTS_MAX_LENGTH}
        placeholder={PLACEHOLDER}
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-fog-dim">
        <span>Only facts you write here are used. The AI is told never to add numbers or skills you don&apos;t list.</span>
        <span className="tabular-nums">
          {value.length.toLocaleString("en-IN")} / {PROJECTS_MAX_LENGTH.toLocaleString("en-IN")}
        </span>
      </div>
      <FieldError message={error} />
    </Section>
  );
}
