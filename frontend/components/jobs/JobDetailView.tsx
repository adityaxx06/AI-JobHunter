"use client";

// Job detail, two columns on desktop:
//   left   header · why this job matches · prepare your application (AI, on
//          request) · description (headings and lists recovered from the
//          plain text)
//   right  your match (gauge, trust, AI verdict) with Apply / Save / Track,
//          then the job facts. It stays in view while the left side scrolls.
// On phones the match card follows the header and an Apply bar stays pinned
// to the bottom of the screen. Backend values only; every optional piece
// hides itself when its data is missing.
// Quick apply: Apply copies the apply kit's cover note (when there is one),
// opens the job's site, and asks "Did you apply?" when you come back. Yes
// tracks it as Applied; the job's own Submit is always yours to press.
import Link from "next/link";
import { useState } from "react";
import { ApplyKitCard } from "@/components/jobs/ApplyKit";
import { ApplyButton, SaveButton } from "@/components/jobs/JobActions";
import { useQuickApply } from "@/components/jobs/useQuickApply";
import { StatusBadge } from "@/components/applications/StatusBadge";
import { isFreshPosting } from "@/components/JobCard";
import { HalfMeter } from "@/components/ui/HalfMeter";
import { CheckIcon, ClockIcon, PinIcon } from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import { RecommendationBadge } from "@/components/ui/Score";
import { parseDescription } from "@/lib/description";
import {
  formatEmploymentType,
  formatPostedDate,
  formatRelativeDate,
  formatSalary,
  formatSource,
  formatWorkMode,
  matchBand,
  trustBand,
} from "@/lib/format";
import { canMarkApplied, copyMessage } from "@/lib/quickApply";
import { cn } from "@/lib/utils";
import type { ApplicationItem, JobDetail } from "@/types/job";

function Card({
  id,
  title,
  sub,
  className,
  children,
}: {
  id: string;
  title: string;
  sub?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("card p-5 sm:p-6", className)}>
      <h2 id={id} className="widget-title">
        {title}
      </h2>
      {sub ? <p className="widget-sub">{sub}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Description({ text }: { text: string }) {
  const blocks = parseDescription(text);
  return (
    <div className="max-w-[72ch] text-sm leading-relaxed text-zinc-300">
      {blocks.map((block, index) =>
        block.type === "heading" ? (
          <h3 key={index} className="mb-2 mt-6 text-[15px] font-semibold text-zinc-50 first:mt-0">
            {block.text}
          </h3>
        ) : block.type === "list" ? (
          block.ordered ? (
            <ol key={index} className="mb-3 list-decimal space-y-1.5 pl-5 marker:text-fog">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ol>
          ) : (
            <ul key={index} className="mb-3 list-disc space-y-1.5 pl-5 marker:text-chart">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          )
        ) : (
          <p key={index} className="mb-3 whitespace-pre-line">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}

function TrackApplication({
  application,
  pending,
  error,
  onMarkApplied,
  asking,
  copyLine,
  onDismissAsk,
}: {
  application: ApplicationItem | null;
  pending: boolean;
  error: string | null;
  onMarkApplied: () => void;
  /** Back from the job's site after Quick apply. */
  asking: boolean;
  copyLine: string | null;
  onDismissAsk: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if ((asking || confirming) && canMarkApplied(application?.status)) {
    const close = () => {
      setConfirming(false);
      onDismissAsk();
    };
    return (
      <div
        className={cn("rounded-xl border bg-ink-850 px-3.5 py-3", asking ? "border-accent/60" : "border-line")}
        role="group"
        aria-label={asking ? "Did you apply?" : "Confirm tracking this application"}
      >
        <p className="text-sm font-medium text-zinc-100">{asking ? "Did you apply?" : "Mark as applied?"}</p>
        <p className="mt-0.5 text-xs text-fog">
          {asking
            ? "Yes adds this job to your Applications board as Applied, dated today."
            : "Adds this job to your Applications board with today's date."}
        </p>
        {asking && copyLine ? <p className="mt-1.5 text-xs text-fog">{copyLine}</p> : null}
        {error ? (
          <p role="alert" className="mt-1.5 text-xs text-danger">
            {error}
          </p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost flex-1 py-1.5">
            {asking ? "Not yet" : "Cancel"}
          </button>
          <button type="button" onClick={onMarkApplied} disabled={pending} className="btn-primary flex-1 py-1.5">
            {pending ? "Saving…" : "Yes, I applied"}
          </button>
        </div>
      </div>
    );
  }

  if (application) {
    const when = formatRelativeDate(application.applied_at, "Applied") ?? "Tracked";
    return (
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl bg-ink-850 px-3.5 py-3">
        <StatusBadge status={application.status} />
        <span className="text-xs text-fog">{when}</span>
        <Link href="/applications" className="ml-auto text-xs font-semibold text-accent-soft hover:underline">
          Open board
        </Link>
      </div>
    );
  }

  return (
    <div>
      <button type="button" onClick={() => setConfirming(true)} className="btn-ghost w-full">
        <CheckIcon size={15} /> I&apos;ve applied, track it
      </button>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function JobDetailView({
  job,
  saved,
  savePending,
  saveError,
  onToggleSave,
  application,
  appPending,
  appError,
  onMarkApplied,
}: {
  job: JobDetail;
  saved: boolean;
  savePending: boolean;
  saveError: string | null;
  onToggleSave: () => void;
  application: ApplicationItem | null;
  appPending: boolean;
  appError: string | null;
  onMarkApplied: () => void;
}) {
  const intelligence = job.intelligence;
  const workMode = formatWorkMode(job.location, job.is_remote);
  const employment = formatEmploymentType(job.employment_type);
  const salary = formatSalary(job.salary_min, job.salary_max, job.currency);
  const source = formatSource(job.source);
  const posted = formatPostedDate(job.posted_at);
  const postedAgo = formatRelativeDate(job.posted_at, "Posted");
  const fresh = isFreshPosting(job.posted_at);
  const strengths = (intelligence?.strengths ?? []).slice(0, 12);
  const missing = (intelligence?.missing_skills ?? []).slice(0, 8);
  const skills = (job.skills ?? []).map((skill) => skill.trim()).filter(Boolean).slice(0, 16);
  const description = job.description?.trim() ? job.description : null;
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const quick = useQuickApply(coverNote, application?.status ?? null);
  const askOnPhone = quick.asking && canMarkApplied(application?.status);

  const facts: { label: string; value: string }[] = [
    ...(employment ? [{ label: "Job type", value: employment }] : []),
    ...(job.location?.trim() ? [{ label: "Location", value: job.location.trim() }] : []),
    ...(job.is_remote !== null ? [{ label: "Remote", value: job.is_remote ? "Yes" : "No" }] : []),
    ...(salary ? [{ label: "Salary", value: salary }] : []),
    ...(source ? [{ label: "Found on", value: source }] : []),
    ...(posted ? [{ label: "Posted", value: posted }] : []),
  ];

  return (
    <>
      <div className="animate-rise">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Header */}
          <section aria-labelledby="job-title" className="card p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <CompanyAvatar name={job.company ?? job.title} size={52} className="rounded-full" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fog">{job.company ?? "Company not listed"}</p>
                <h1 id="job-title" className="mt-0.5 text-xl font-semibold leading-snug tracking-tight text-zinc-50 sm:text-2xl">
                  {job.title ?? "Untitled role"}
                </h1>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {intelligence ? <RecommendationBadge value={intelligence.recommendation} /> : null}
              {fresh ? (
                <span className="inline-flex items-center rounded-md bg-accent/[0.14] px-2 py-0.5 text-xs font-semibold text-accent-soft">New</span>
              ) : null}
              {employment ? <span className="chip">{employment}</span> : null}
              {workMode ? (
                <span className="chip">
                  <PinIcon size={12} className="text-fog-dim" /> {workMode}
                </span>
              ) : null}
              {salary ? <span className="chip">{salary}</span> : null}
              {postedAgo ? (
                <span className="chip">
                  <ClockIcon size={12} className="text-fog-dim" /> {postedAgo}
                </span>
              ) : null}
            </div>
          </section>

          {/* Match + actions (right column on desktop, sticky) */}
          <aside className="space-y-4 lg:sticky lg:top-5 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-start">
            <section aria-labelledby="your-match" className="card p-5">
              <h2 id="your-match" className="widget-title">
                Your match
              </h2>
              <p className="widget-sub">How well this job fits your profile</p>

              {intelligence ? (
                <>
                  <div
                    className="relative mt-4 flex flex-col items-center"
                    role="img"
                    aria-label={`Match ${intelligence.match_score} out of 100, ${matchBand(intelligence.match_score).toLowerCase()}`}
                  >
                    <HalfMeter value={intelligence.match_score} className="max-w-[200px]" />
                    <div className="absolute bottom-0 text-center">
                      <p className="text-[32px] font-semibold leading-none tracking-tight text-zinc-50">
                        {intelligence.match_score}
                        <span className="text-lg text-fog">%</span>
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-center text-sm font-medium text-zinc-200">{matchBand(intelligence.match_score)} match</p>
                  <dl className="mt-4 grid grid-cols-2 divide-x divide-line rounded-xl bg-ink-850 py-3 text-center">
                    <div>
                      <dt className="text-[11px] font-medium text-fog">Trust</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-zinc-100">
                        {intelligence.trust_score}
                        <span className="font-normal text-fog"> · {trustBand(intelligence.trust_score)}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium text-fog">AI says</dt>
                      <dd className="mt-1 flex justify-center">
                        <RecommendationBadge value={intelligence.recommendation} />
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="mt-4 rounded-xl bg-ink-850 px-4 py-3 text-sm text-fog">
                  The AI hasn&apos;t scored this job yet. It&apos;s scored with the next email digest.
                </p>
              )}

              <div className="mt-5 space-y-2">
                <ApplyButton applyUrl={job.apply_url} title={job.title} onApply={quick.begin} className="w-full py-2.5" />
                {job.apply_url && coverNote ? (
                  <p className="text-center text-[11px] leading-snug text-fog-dim">Apply copies your cover note first.</p>
                ) : null}
                <SaveButton
                  saved={saved}
                  pending={savePending}
                  onToggle={onToggleSave}
                  title={job.title}
                  className="w-full rounded-xl py-2.5"
                />
                {saveError ? (
                  <p role="alert" className="text-xs text-danger">
                    {saveError}
                  </p>
                ) : null}
                <div aria-live="polite">
                  <TrackApplication
                    application={application}
                    pending={appPending}
                    error={appError}
                    onMarkApplied={onMarkApplied}
                    asking={quick.asking}
                    copyLine={copyMessage(quick.copy)}
                    onDismissAsk={quick.dismiss}
                  />
                </div>
              </div>
            </section>

            {facts.length > 0 ? (
              <section aria-labelledby="job-facts" className="card p-5">
                <h2 id="job-facts" className="widget-title">
                  Job details
                </h2>
                <dl className="mt-3 divide-y divide-line-soft">
                  {facts.map((fact) => (
                    <div key={fact.label} className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="shrink-0 text-xs font-medium text-fog">{fact.label}</dt>
                      <dd className="min-w-0 truncate text-right text-sm text-zinc-100" title={fact.value}>
                        {fact.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
          </aside>

          {/* Why it matches */}
          <Card id="why-matches" title="Why this job matches" sub="The AI's reading of the job against your profile">
            {intelligence?.reason ? (
              <p className="max-w-[72ch] text-sm leading-relaxed text-zinc-200">{intelligence.reason}</p>
            ) : (
              <p className="text-sm text-fog">No AI analysis for this job yet.</p>
            )}
            {strengths.length > 0 || missing.length > 0 ? (
              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                {strengths.length > 0 ? (
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-200">Your strengths</h3>
                    <ul aria-label="Your strengths" className="mt-2 space-y-2">
                      {strengths.map((strength) => (
                        <li key={strength} className="flex gap-2 text-sm leading-snug text-zinc-300">
                          <CheckIcon size={15} className="mt-0.5 shrink-0 text-positive" />
                          {strength}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {missing.length > 0 ? (
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-200">Skills to strengthen</h3>
                    <ul aria-label="Skills to strengthen" className="mt-2 flex flex-wrap gap-1.5">
                      {missing.map((skill) => (
                        <li
                          key={skill}
                          className="rounded-lg border border-accent/40 bg-accent/[0.07] px-2.5 py-1 text-xs font-medium text-zinc-100"
                        >
                          {skill}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
            {skills.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-xs font-semibold text-zinc-200">Skills in the listing</h3>
                <ul aria-label="Skills in the listing" className="mt-2 flex flex-wrap gap-1.5">
                  {skills.map((skill) => (
                    <li key={skill} className="chip">
                      {skill}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          {/* Apply kit: one AI call when asked */}
          <ApplyKitCard jobId={job.id} applicationStatus={application?.status ?? null} onCoverNote={setCoverNote} />

          {/* Description */}
          <Card id="job-description" title="Job description">
            {description ? <Description text={description} /> : <p className="text-sm text-fog">The listing has no description.</p>}
          </Card>
        </div>
      </div>

      {/* Phones: Apply stays one tap away; after Quick apply the bar asks "Did you apply?".
          It sits outside .animate-rise: that animation leaves a transform behind,
          which would pin the bar to the end of the page instead of the screen.
          data-phone-bar: the app footer leaves room for it (globals.css). */}
      <div data-phone-bar className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-line bg-ink-900/95 px-4 py-3 backdrop-blur lg:hidden">
        {askOnPhone ? (
          <>
            <p className={cn("min-w-0 flex-1 text-sm font-medium", appError ? "text-danger" : "text-zinc-100")}>
              {appError ? "Couldn't save. Try again?" : "Did you apply?"}
            </p>
            <button type="button" onClick={quick.dismiss} disabled={appPending} className="btn-ghost py-2">
              Not yet
            </button>
            <button type="button" onClick={onMarkApplied} disabled={appPending} className="btn-primary py-2">
              {appPending ? "Saving…" : "Yes, I applied"}
            </button>
          </>
        ) : (
          <>
            <SaveButton saved={saved} pending={savePending} onToggle={onToggleSave} title={job.title} compact className="h-10 w-10 rounded-xl" />
            <ApplyButton applyUrl={job.apply_url} title={job.title} onApply={quick.begin} className="flex-1 py-2.5" />
          </>
        )}
      </div>
    </>
  );
}
