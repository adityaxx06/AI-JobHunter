"use client";

// Saved jobs: everything bookmarked, newest save first (or best match).
// Three summary tiles on top, then the usual job cards with when each was
// saved and a one-tap "Mark applied" that moves it onto the Applications
// board. Unsaving a card removes it here straight away. Client-rendered so
// `next build` never needs the API.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { JobCard, toJobCardData } from "@/components/JobCard";
import { AppShell } from "@/components/layout/AppShell";
import { useApplicationStatus } from "@/components/applications/ApplicationStatusContext";
import { useSavedJobs } from "@/components/saved/SavedJobsContext";
import { BookmarkIcon, CheckIcon, RefreshIcon } from "@/components/ui/icons";
import { CountUp } from "@/components/ui/motion";
import { Segmented } from "@/components/ui/Segmented";
import { JobCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { createApplication, getSavedJobs, updateApplication } from "@/lib/api";
import { formatRelativeDate } from "@/lib/format";
import type { SavedJobItem } from "@/types/job";

type Order = "saved" | "match";

const ORDER_OPTIONS: { value: Order; label: string }[] = [
  { value: "saved", label: "Recently saved" },
  { value: "match", label: "Best match" },
];

export default function SavedPage() {
  const { savedIds, loaded, pendingId, error: saveError, toggleSave } = useSavedJobs();
  const { statusByJobId, setJobStatus } = useApplicationStatus();
  const { toast } = useToast();
  const [items, setItems] = useState<SavedJobItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [order, setOrder] = useState<Order>("saved");
  const [tracking, setTracking] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getSavedJobs(undefined, 200, controller.signal)
      .then((response) => {
        setItems(response.items);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [tick]);

  // A job unsaved here (or anywhere else) leaves the list without a refetch.
  const visible = useMemo(() => {
    const list = loaded ? items.filter((item) => savedIds.has(item.id)) : items;
    if (order === "match") {
      return [...list].sort((a, b) => (b.match_score ?? -1) - (a.match_score ?? -1));
    }
    return list;
  }, [items, savedIds, loaded, order]);

  const applyCount = visible.filter((item) => item.recommendation === "APPLY").length;
  const trackedCount = visible.filter((item) => {
    const state = statusByJobId.get(item.id);
    return state !== undefined && state !== "saved";
  }).length;

  const markApplied = useCallback(
    (item: SavedJobItem) => {
      if (tracking) return;
      setTracking(item.id);
      // Already on the board as "Saved": move it; otherwise add it.
      const request =
        statusByJobId.get(item.id) === "saved"
          ? updateApplication(item.id, { status: "applied" })
          : createApplication({ job_id: item.id, status: "applied" });
      request
        .then((created) => {
          setJobStatus(item.id, created.status);
          toast({ title: "Marked as applied", description: "It's on your Applications board now.", tone: "success" });
        })
        .catch(() => {
          toast({ title: "Couldn't track this job", description: "Try again in a moment.", tone: "error" });
        })
        .finally(() => setTracking(null));
    },
    [tracking, statusByJobId, setJobStatus, toast],
  );

  return (
    <AppShell title="Saved jobs">
      {/* Summary */}
      <dl className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Saved", value: visible.length, hint: "jobs bookmarked" },
          // A third of a small phone fits about ten characters, so this one has a short label there.
          { label: "AI says apply", phoneLabel: "AI picks", value: applyCount, hint: "strong fits among them" },
          { label: "Applied", value: trackedCount, hint: "already on your board" },
        ].map((stat) => (
          <div key={stat.label} className="card min-w-0 px-3 py-3 sm:px-5 sm:py-4">
            <dt className="text-xs font-medium text-fog sm:text-sm">
              {stat.phoneLabel ? (
                <>
                  <span className="sm:hidden">{stat.phoneLabel}</span>
                  <span className="hidden sm:inline">{stat.label}</span>
                </>
              ) : (
                stat.label
              )}
            </dt>
            <dd className="mt-1 text-2xl font-semibold leading-none tracking-tight text-zinc-50 sm:text-[28px]">
              {status === "loading" ? "—" : <CountUp value={stat.value} className="normal-nums" />}
            </dd>
            <dd className="mt-1.5 text-[11px] text-fog-dim max-sm:line-clamp-2 max-sm:leading-snug sm:truncate sm:text-xs">{stat.hint}</dd>
          </div>
        ))}
      </dl>

      {status === "loading" ? (
        <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2" aria-label="Loading saved jobs">
          {[0, 1].map((key) => (
            <JobCardSkeleton key={key} />
          ))}
        </div>
      ) : status === "error" ? (
        <div role="alert" className="card mt-6 flex flex-col items-center px-6 py-12 text-center">
          <h2 className="text-base font-semibold">Couldn&apos;t load your saved jobs</h2>
          <p className="mt-1.5 max-w-sm text-sm text-fog">The API isn&apos;t responding. Make sure the backend is running, then retry.</p>
          <button type="button" onClick={() => setTick((value) => value + 1)} className="btn-ghost mt-5">
            <RefreshIcon size={15} /> Retry
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="card mt-6 flex flex-col items-center border-dashed px-6 py-14 text-center shadow-none">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/[0.14] text-accent-soft">
            <BookmarkIcon size={20} />
          </span>
          <h2 className="mt-4 text-base font-semibold">Nothing saved yet</h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog">
            Tap the bookmark on any job and it waits for you here, with its match score and a one-tap way to track it.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/jobs?sort=match" className="btn-primary">
              See your best matches
            </Link>
            <Link href="/jobs" className="btn-ghost">
              Browse all jobs
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-fog" aria-live="polite">
              <span className="text-base font-semibold tabular-nums text-zinc-50">{visible.length}</span>{" "}
              {visible.length === 1 ? "saved job" : "saved jobs"}
            </p>
            <Segmented label="Order" layoutId="saved-order" size="sm" options={ORDER_OPTIONS} value={order} onChange={setOrder} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visible.map((item) => {
              const applicationStatus = statusByJobId.get(item.id) ?? null;
              const canTrack = applicationStatus === null || applicationStatus === "saved";
              return (
                <JobCard
                  key={item.id}
                  job={toJobCardData(item)}
                  saved={savedIds.has(item.id) || !loaded}
                  savePending={pendingId === item.id}
                  saveError={pendingId === item.id ? saveError : null}
                  onToggleSave={() => toggleSave(item.id)}
                  applicationStatus={applicationStatus}
                  note={formatRelativeDate(item.saved_at, "Saved")}
                  extraAction={
                    canTrack ? (
                      <button
                        type="button"
                        onClick={() => markApplied(item)}
                        disabled={tracking !== null}
                        title="Add it to your Applications board as applied"
                        className="btn-ghost h-[34px] px-3 py-0 text-xs"
                      >
                        <CheckIcon size={13} />
                        {tracking === item.id ? "Saving…" : "Mark applied"}
                      </button>
                    ) : null
                  }
                />
              );
            })}
          </div>
        </>
      )}
    </AppShell>
  );
}
