"use client";

// "Prepare my application" on the job page. One AI call when asked, never on
// its own. The kit is kept in this browser per job (lib/applyKit), so coming
// back costs nothing; Regenerate makes one more call. The candidate's name is
// added to the cover note here and is never sent to the AI.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, CopyIcon, RefreshIcon, SparkIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, createApplyKit, getProfile } from "@/lib/api";
import {
  gapsText,
  isInterviewStage,
  loadKit,
  parseKitResponse,
  pointsText,
  questionsText,
  saveKit,
  skillsText,
  withSignature,
} from "@/lib/applyKit";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import { runTimeLabel } from "@/lib/runs";
import { cn } from "@/lib/utils";
import type { ApplyKitResponse } from "@/types/applyKit";

interface ProfileFacts {
  name: string | null;
  supportsProjects: boolean;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers or no permission: fall back to a hidden text box.
    try {
      const box = document.createElement("textarea");
      box.value = text;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      const done = document.execCommand("copy");
      box.remove();
      return done;
    } catch {
      return false;
    }
  }
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    const ok = await copyToClipboard(text);
    setState(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors",
        state === "copied" ? "text-positive" : state === "failed" ? "text-danger" : "text-fog hover:bg-ink-850 hover:text-zinc-100",
      )}
    >
      {state === "copied" ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}</span>
    </button>
  );
}

function KitBlock({
  id,
  title,
  copy,
  className,
  children,
}: {
  id: string;
  title: string;
  copy?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("rounded-xl border border-line-soft bg-ink-850/60 p-4", className)}>
      <div className="flex min-h-[26px] items-center justify-between gap-3">
        <h3 id={id} className="text-xs font-semibold text-zinc-200">
          {title}
        </h3>
        {copy ? <CopyButton text={copy} label={`Copy ${title.toLowerCase()}`} /> : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Questions({ result, openAtStart }: { result: ApplyKitResponse; openAtStart: boolean }) {
  const [open, setOpen] = useState(openAtStart);
  const questions = result.kit.interview_questions;
  if (questions.length === 0) return null;
  return (
    <section aria-labelledby="kit-questions" className="rounded-xl border border-line-soft bg-ink-850/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 id="kit-questions" className="min-w-0 text-xs font-semibold text-zinc-200">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="kit-questions-list"
            className="inline-flex items-center gap-1.5 text-left hover:text-zinc-50"
          >
            <ChevronDownIcon size={14} className={cn("shrink-0 transition-transform", open ? "" : "-rotate-90")} />
            Likely interview questions ({questions.length})
          </button>
        </h3>
        {open ? <CopyButton text={questionsText(result.kit)} label="Copy interview questions" /> : null}
      </div>
      {open ? (
        <ol id="kit-questions-list" className="mt-3 space-y-3">
          {questions.map((item, index) => (
            <li key={index} className="flex gap-2.5 text-sm leading-snug">
              <span className="mt-px w-4 shrink-0 text-right text-xs font-semibold text-fog">{index + 1}.</span>
              <div className="min-w-0">
                <p className="text-zinc-100">{item.question}</p>
                {item.hint ? <p className="mt-1 text-xs leading-relaxed text-fog">Hint: {item.hint}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function KitView({
  result,
  profile,
  interviewStage,
}: {
  result: ApplyKitResponse;
  profile: ProfileFacts | null;
  interviewStage: boolean;
}) {
  const { kit } = result;
  const note = withSignature(kit.cover_note, profile?.name);
  return (
    <div className="space-y-3">
      {kit.fit_summary ? (
        <KitBlock id="kit-fit" title="Why you fit" copy={kit.fit_summary}>
          <p className="text-sm leading-relaxed text-zinc-200">{kit.fit_summary}</p>
        </KitBlock>
      ) : null}

      {kit.highlight_skills.length > 0 || kit.gaps.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {kit.highlight_skills.length > 0 ? (
            <KitBlock id="kit-skills" title="Skills to put first" copy={skillsText(kit)}>
              <ul aria-label="Skills to put first" className="flex flex-wrap gap-1.5">
                {kit.highlight_skills.map((skill) => (
                  <li key={skill} className="chip">
                    {skill}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-fog-dim">All from your profile.</p>
            </KitBlock>
          ) : null}
          {kit.gaps.length > 0 ? (
            <KitBlock id="kit-gaps" title="Gaps and how to handle them" copy={gapsText(kit)}>
              <ul className="space-y-2">
                {kit.gaps.map((gap) => (
                  <li key={gap.skill} className="text-sm leading-snug">
                    <span className="font-medium text-zinc-100">{gap.skill}</span>
                    <span className="text-fog">: {gap.advice}</span>
                  </li>
                ))}
              </ul>
            </KitBlock>
          ) : null}
        </div>
      ) : null}

      {kit.resume_points.length > 0 ? (
        <KitBlock id="kit-points" title="Resume points for this job" copy={pointsText(kit)}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-snug text-zinc-200 marker:text-chart">
            {kit.resume_points.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        </KitBlock>
      ) : (
        <p className="rounded-xl border border-dashed border-line px-4 py-3 text-xs leading-relaxed text-fog">
          {profile && !profile.supportsProjects ? (
            <>Resume points need your projects. Run database migration 004 to add the Projects &amp; experience box to your Profile.</>
          ) : (
            <>
              Want resume points rewritten for this job?{" "}
              <Link href="/profile" className="font-semibold text-accent-soft hover:underline">
                Add your projects &amp; experience
              </Link>{" "}
              on your Profile, then regenerate.
            </>
          )}
        </p>
      )}

      {note ? (
        <KitBlock id="kit-note" title="Cover note" copy={note}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-200">{note}</p>
          {!profile?.name ? (
            <p className="mt-2 text-xs text-fog-dim">Add your name on your Profile and it is signed here for you.</p>
          ) : null}
        </KitBlock>
      ) : null}

      <Questions key={result.generated_at} result={result} openAtStart={interviewStage} />
    </div>
  );
}

export function ApplyKitCard({ jobId, applicationStatus }: { jobId: string; applicationStatus: string | null }) {
  const profileId = DEFAULT_PROFILE_ID;
  const [result, setResult] = useState<ApplyKitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileFacts | null>(null);
  const inFlight = useRef(false);

  // The saved kit is read after mount (the server render has no storage).
  useEffect(() => {
    setResult(loadKit(profileId, jobId));
    setError(null);
  }, [profileId, jobId]);

  // The name for the signature and the projects hint, once there is a kit to show.
  const hasKit = result !== null;
  useEffect(() => {
    if (!hasKit || profile) return;
    let live = true;
    getProfile(profileId)
      .then((response) => {
        if (!live) return;
        setProfile({
          name: response.profile.full_name?.trim() || null,
          supportsProjects: response.supports_projects_experience === true,
        });
      })
      .catch(() => undefined); // the kit still shows, just unsigned
    return () => {
      live = false;
    };
  }, [hasKit, profile, profileId]);

  async function prepare() {
    if (inFlight.current) return; // a double click must not spend two AI calls
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const fresh = parseKitResponse(await createApplyKit(jobId, profileId));
      if (!fresh) throw new Error("The AI returned something unusable. Try again.");
      setResult(fresh);
      saveKit(fresh);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const interviewStage = isInterviewStage(applicationStatus);

  return (
    <section aria-labelledby="apply-kit" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="apply-kit" className="widget-title">
            Prepare your application
          </h2>
          <p className="widget-sub">
            {result
              ? `AI-written · ${runTimeLabel(result.generated_at)}. Check every line before you use it.`
              : "Tailored help for this job, written by AI when you ask"}
          </p>
        </div>
        {result ? (
          <button
            type="button"
            onClick={prepare}
            disabled={busy}
            title="Writes a new kit (one more AI call)"
            className="btn-ghost shrink-0 py-1.5"
          >
            <RefreshIcon size={14} className={busy ? "animate-spin" : ""} />
            {busy ? "Regenerating…" : "Regenerate"}
          </button>
        ) : null}
      </div>

      <div className="mt-4">
        {error ? (
          <p role="alert" className="mb-3 rounded-xl border border-danger/40 bg-danger/[0.07] px-3.5 py-2.5 text-sm text-danger">
            {error}
          </p>
        ) : null}

        {busy && !result ? (
          <div role="status" aria-label="Preparing your application kit" className="space-y-3">
            <p className="text-sm text-caution">Writing your kit… this takes about 10 to 30 seconds.</p>
            <Skeleton className="h-16 w-full" />
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
            <Skeleton className="h-28 w-full" />
          </div>
        ) : result ? (
          <div className={cn(busy && "opacity-60 transition-opacity")} aria-busy={busy}>
            <KitView result={result} profile={profile} interviewStage={interviewStage} />
          </div>
        ) : (
          <div>
            <ul className="grid gap-x-6 gap-y-1.5 text-sm text-zinc-300 sm:grid-cols-2">
              {[
                "Why you fit, in two or three lines",
                "Skills to put first, from your profile",
                "Gaps, with honest advice",
                "Resume points from your projects",
                "A short cover note",
                "Likely interview questions",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <CheckIcon size={15} className="mt-0.5 shrink-0 text-positive" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-fog-dim">
              Uses one AI call. Sends your skills, education, target roles and projects with this job, never your
              name, email or phone.
            </p>
            <button type="button" onClick={prepare} disabled={busy} className="btn-primary mt-4">
              <SparkIcon size={15} /> Prepare my application
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
