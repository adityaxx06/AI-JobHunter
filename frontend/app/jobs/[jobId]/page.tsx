"use client";

// /jobs/[jobId] — full job detail from GET /api/jobs/{id} (+ stored
// intelligence for the default profile). Real data only: every optional
// section hides when its field is absent. Client-rendered so the build never
// needs the API or a job ID up front.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { JobDetailView } from "@/components/jobs/JobDetailView";
import { AppShell } from "@/components/layout/AppShell";
import { BackIcon, RefreshIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { useSavedJobs } from "@/components/saved/SavedJobsContext";
import { useApplicationStatus } from "@/components/applications/ApplicationStatusContext";
import { createApplication, getApplication, getJob, updateApplication } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import type { ApplicationItem, JobDetail } from "@/types/job";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type DetailStatus = "loading" | "ready" | "not-found" | "invalid" | "error";

function DetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]" aria-label="Loading job details">
      <div className="space-y-4">
        <div className="card p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <Skeleton className="h-[52px] w-[52px] shrink-0 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-2 h-7 w-3/4" />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
        </div>
        <div className="card p-5 sm:p-6">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-5/6" />
          <Skeleton className="mt-2 h-4 w-2/3" />
        </div>
        <div className="card p-5 sm:p-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-4 h-40 w-full" />
        </div>
      </div>
      <div className="card p-5">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="mx-auto mt-6 h-24 w-48 rounded-t-full" />
        <Skeleton className="mt-6 h-11 w-full rounded-xl" />
        <Skeleton className="mt-2 h-11 w-full rounded-xl" />
      </div>
    </div>
  );
}

function Problem({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div role="alert" className="card flex flex-col items-center px-6 py-14 text-center">
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog">{body}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>
    </div>
  );
}

function JobsLink() {
  return (
    <Link href="/jobs" className="btn-ghost">
      <BackIcon size={15} />
      Back to Jobs
    </Link>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-fog transition-colors hover:text-zinc-100"
    >
      <BackIcon size={16} />
      Back to Jobs
    </button>
  );
}

export default function JobDetailPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const jobId = params.jobId;
  const [status, setStatus] = useState<DetailStatus>("loading");
  const [job, setJob] = useState<JobDetail | null>(null);
  const [application, setApplication] = useState<ApplicationItem | null>(null);
  const [appPending, setAppPending] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const { savedIds, pendingId, error: saveError, toggleSave } = useSavedJobs();
  const { setJobStatus } = useApplicationStatus();
  const requestId = useRef(0);

  const load = useCallback(() => {
    if (!UUID_RE.test(jobId)) {
      setStatus("invalid");
      return;
    }
    const current = ++requestId.current;
    setStatus("loading");
    Promise.allSettled([
      getJob(jobId, DEFAULT_PROFILE_ID),
      getApplication(jobId, DEFAULT_PROFILE_ID),
    ]).then(([jobResult, appResult]) => {
      if (current !== requestId.current) return;
      if (jobResult.status === "rejected") {
        const apiStatus =
          typeof jobResult.reason === "object" &&
          jobResult.reason !== null &&
          "status" in jobResult.reason
            ? (jobResult.reason as { status: number }).status
            : 0;
        setStatus(apiStatus === 404 ? "not-found" : "error");
        return;
      }
      setJob(jobResult.value);
      // A missing tracker row is normal (not an error) — it means untracked.
      setApplication(appResult.status === "fulfilled" ? appResult.value : null);
      setAppError(null);
      setStatus("ready");
    });
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const goBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/jobs");
    }
  }, [router]);

  const handleMarkApplied = useCallback(() => {
    if (appPending) return;
    setAppPending(true);
    setAppError(null);
    // Already on the board as Saved: move it to Applied (creating would return the Saved row unchanged).
    const save =
      application?.status === "saved"
        ? updateApplication(jobId, { status: "applied" }, DEFAULT_PROFILE_ID)
        : createApplication({ job_id: jobId, status: "applied" }, DEFAULT_PROFILE_ID);
    save
      .then((saved) => {
        setApplication(saved);
        setJobStatus(jobId, saved.status);
      })
      .catch(() => {
        setAppError("Couldn't track this application. Try again.");
      })
      .finally(() => {
        setAppPending(false);
      });
  }, [appPending, application?.status, jobId, setJobStatus]);

  return (
    <AppShell title="Job details">
      <div className="mb-4">
        <BackButton onBack={goBack} />
      </div>

      {status === "loading" ? (
        <DetailSkeleton />
      ) : status === "ready" && job ? (
        <JobDetailView
          job={job}
          saved={savedIds.has(job.id)}
          savePending={pendingId === job.id}
          saveError={pendingId === job.id ? saveError : null}
          onToggleSave={() => toggleSave(job.id)}
          application={application}
          appPending={appPending}
          appError={appError}
          onMarkApplied={handleMarkApplied}
        />
      ) : status === "not-found" ? (
        <Problem title="Job not found" body="This job may have been removed or is no longer available.">
          <JobsLink />
        </Problem>
      ) : status === "invalid" ? (
        <Problem title="Invalid job link" body="This link doesn't point to a valid job posting.">
          <JobsLink />
        </Problem>
      ) : (
        <Problem title="Couldn't load this job" body="The API isn't responding. Make sure the backend is running, then retry.">
          <button type="button" onClick={load} className="btn-primary">
            <RefreshIcon size={15} />
            Retry
          </button>
          <JobsLink />
        </Problem>
      )}
    </AppShell>
  );
}
