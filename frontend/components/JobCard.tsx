"use client";

// Reusable job card (single canonical implementation).
// Takes a JobCardData view model so dashboard (RankedJob) and explorer
// (JobListItem) render identically. Displays backend values only — scores are
// labeled, never recalculated. Null scores render an honest unavailable state.
import Link from "next/link";
import { ApplyButton, SaveButton } from "@/components/jobs/JobActions";
import { CompanyAvatar, ScoreRing } from "@/components/ui/motion";
import { RecommendationBadge, TrustScore } from "@/components/ui/Score";
import { BookmarkIcon, ClockIcon } from "@/components/ui/icons";
import { statusLabel } from "@/lib/applicationStatus";
import { formatEmploymentType, formatRelativeDate, formatSalary, formatWorkMode, matchBand } from "@/lib/format";
import type { JobListItem, RankedJob } from "@/types/job";

export interface JobCardData {
  job_id: string;
  title: string | null;
  company: string | null;
  location: string | null;
  is_remote: boolean | null;
  employment_type: string | null;
  match_score: number | null;
  trust_score: number | null;
  recommendation: string | null;
  strengths: string[];
  missing_skills: string[];
  reason: string | null;
  reasons: string[];
  postedAt: string | null;
  apply_url: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
}

/** Adapt either API shape into the card view model (no data invented). */
export function toJobCardData(item: RankedJob | JobListItem): JobCardData {
  return {
    job_id: "job_id" in item ? item.job_id : item.id,
    title: item.title,
    company: item.company,
    location: item.location,
    is_remote: item.is_remote,
    employment_type: item.employment_type,
    match_score: item.match_score,
    trust_score: item.trust_score,
    recommendation: item.recommendation,
    strengths: item.strengths ?? [],
    missing_skills: item.missing_skills ?? [],
    reason: item.reason,
    reasons: "reasons" in item && Array.isArray(item.reasons) ? item.reasons : [],
    postedAt: "posted_at" in item ? (item.posted_at ?? null) : null,
    apply_url: item.apply_url,
    salary_min: "salary_min" in item ? item.salary_min : null,
    salary_max: "salary_max" in item ? item.salary_max : null,
    salary_currency: "salary_currency" in item ? item.salary_currency : null,
  };
}

/** Posted within the last two days (only when the date is known). */
export function isFreshPosting(iso: string | null, now: number = Date.now()): boolean {
  if (!iso) return false;
  const time = Date.parse(iso);
  return Number.isFinite(time) && now - time < 2 * 24 * 60 * 60 * 1000;
}

export interface JobCardProps {
  job: JobCardData;
  saved: boolean;
  savePending: boolean;
  saveError: string | null;
  onToggleSave: () => void;
  applicationStatus?: string | null;
  /** Extra footer note, e.g. "Saved 2 days ago". */
  note?: string | null;
  /** Extra footer button placed before Save (e.g. "Mark applied" on the Saved page). */
  extraAction?: React.ReactNode;
}

export function JobCard({
  job,
  saved,
  savePending,
  saveError,
  onToggleSave,
  applicationStatus,
  note,
  extraAction,
}: JobCardProps) {
  const missing = (job.missing_skills ?? []).slice(0, 3);
  const workMode = formatWorkMode(job.location, job.is_remote);
  const employment = formatEmploymentType(job.employment_type);
  const salary = formatSalary(job.salary_min, job.salary_max, job.salary_currency);
  const band = job.match_score === null ? null : matchBand(job.match_score);
  const postedLabel = formatRelativeDate(job.postedAt, "Posted");
  const fresh = isFreshPosting(job.postedAt);
  const reasons = (job.reasons ?? []).map((reason) => reason.trim()).filter(Boolean).slice(0, 6);
  const subtitle = [job.company ?? "Company not listed", workMode].filter(Boolean).join(" · ");

  return (
    <article className="card card-hover group relative flex h-full min-w-0 flex-col p-4 sm:p-5">
      {/* Head: avatar, title, match */}
      <div className="flex items-start gap-3">
        <CompanyAvatar name={job.company ?? job.title} size={40} className="rounded-full" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-snug tracking-tight">
            <Link
              href={`/jobs/${job.job_id}`}
              className="rounded after:absolute after:inset-0 after:content-[''] group-hover:text-accent-soft"
            >
              {job.title ?? "Untitled role"}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-sm text-fog" title={subtitle}>
            {subtitle}
          </p>
        </div>
        <div title={band ? `${band} match` : "Not scored yet"}>
          <ScoreRing value={job.match_score} size={46} label="match" />
        </div>
      </div>

      {/* Badges */}
      <div className="relative mt-3.5 flex flex-wrap items-center gap-1.5">
        {job.recommendation ? (
          <RecommendationBadge value={job.recommendation} />
        ) : (
          <span className="chip text-fog">Not analyzed</span>
        )}
        {fresh ? (
          <span className="inline-flex items-center rounded-md bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent-soft">New</span>
        ) : null}
        {employment ? <span className="chip">{employment}</span> : null}
        {salary ? (
          <span className="chip" aria-label={`Salary ${salary}`}>
            {salary}
          </span>
        ) : null}
        {applicationStatus ? <span className="chip text-zinc-100">{statusLabel(applicationStatus)}</span> : null}
      </div>

      {job.reason ? <p className="relative mt-3 line-clamp-2 text-sm leading-relaxed text-fog">{job.reason}</p> : null}

      {/* Skills the listing wants that the profile lacks (the strengths live on the detail page). */}
      {missing.length > 0 ? (
        <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-fog">To learn</span>
          <ul aria-label="Skills to learn" className="contents">
            {missing.map((skill) => (
              <li
                key={skill}
                title={skill}
                className="max-w-[14rem] truncate rounded-md border border-accent/40 bg-accent/[0.07] px-2 py-0.5 text-xs font-medium text-zinc-200"
              >
                {skill}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {reasons.length > 0 ? (
        <details className="relative z-[2] mt-3 rounded-lg border border-line-soft px-3 py-2 open:bg-ink-850/50">
          <summary className="cursor-pointer text-xs font-medium text-fog hover:text-zinc-200">Why this job?</summary>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {reasons.map((reason) => (
              <li key={reason} className="text-xs leading-relaxed text-zinc-300">
                {reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {/* Footer */}
      <div className="relative z-[2] mt-auto pt-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-3">
          {job.trust_score !== null ? <TrustScore value={job.trust_score} /> : null}
          {postedLabel ? (
            <span className="inline-flex items-center gap-1 text-xs text-fog-dim">
              <ClockIcon size={12} /> {postedLabel}
            </span>
          ) : null}
          {note ? (
            <span className="inline-flex items-center gap-1 text-xs text-fog-dim">
              <BookmarkIcon size={12} /> {note}
            </span>
          ) : null}
          <span className="ml-auto flex items-center gap-2">
            {extraAction}
            <SaveButton saved={saved} pending={savePending} onToggle={onToggleSave} title={job.title} compact />
            <ApplyButton applyUrl={job.apply_url} title={job.title} />
          </span>
        </div>
        {saveError ? (
          <p role="alert" className="mt-2 text-xs text-danger">
            {saveError}
          </p>
        ) : null}
      </div>
    </article>
  );
}
