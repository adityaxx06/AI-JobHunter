"use client";

// /applications — the application board. Four summary tiles, then one column
// per stage (Saved → Applied → Assessment → Interview → Offer → Closed).
// Each card has a "Move to" menu (optimistic; reverts with a message if the
// API refuses) and opens a dialog for notes, the next step's date and
// "Remove from tracker". One list fetch (limit 100);
// grouping happens in the browser. On narrow screens the columns stack.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApplicationStatus } from "@/components/applications/ApplicationStatusContext";
import { ApplicationModal } from "@/components/applications/ApplicationModal";
import { BoardCard } from "@/components/applications/BoardCard";
import { StatusDot } from "@/components/applications/StatusBadge";
import { AppShell } from "@/components/layout/AppShell";
import { ApplicationsIcon, RefreshIcon } from "@/components/ui/icons";
import { CountUp } from "@/components/ui/motion";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { ApiError, deleteApplication, getApplications, updateApplication } from "@/lib/api";
import { BOARD_COLUMNS, groupByColumn, statusLabel } from "@/lib/applicationStatus";
import { activeProfileId } from "@/lib/session";
import type { ApplicationItem } from "@/types/job";

type PageStatus = "loading" | "ready" | "error";

const BOARD_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6";

export default function ApplicationsPage() {
  const [status, setStatus] = useState<PageStatus>("loading");
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [supportsNextStep, setSupportsNextStep] = useState(false);
  const { setJobStatus } = useApplicationStatus();
  const { toast } = useToast();
  const requestId = useRef(0);

  const load = useCallback(() => {
    const current = ++requestId.current;
    setStatus("loading");
    getApplications(activeProfileId(), { limit: 100, offset: 0 })
      .then((response) => {
        if (current !== requestId.current) return;
        setItems(response.items);
        setSupportsNextStep(Boolean(response.supports_next_step));
        setStatus("ready");
      })
      .catch(() => {
        if (current !== requestId.current) return;
        setStatus("error");
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => groupByColumn(items), [items]);
  const count = (...statuses: string[]) => items.filter((item) => statuses.includes(item.status)).length;
  const tiles = [
    { label: "Tracked", value: items.length, hint: "applications on the board" },
    { label: "In progress", value: count("applied", "assessment", "interview"), hint: "waiting to hear back" },
    { label: "Interviews", value: count("interview"), hint: "at the interview stage" },
    { label: "Offers", value: count("offer"), hint: "offers received" },
  ];

  const selected = selectedId ? (items.find((item) => item.id === selectedId) ?? null) : null;

  const replace = (updated: ApplicationItem) =>
    setItems((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));

  const move = useCallback(
    (application: ApplicationItem, next: string) => {
      if (next === application.status || movingId) return;
      setMovingId(application.id);
      // Optimistic: the card jumps columns now and comes back if the API says no.
      replace({ ...application, status: next });
      updateApplication(application.job_id, { status: next }, activeProfileId())
        .then((updated) => {
          replace(updated);
          setJobStatus(updated.job_id, updated.status);
          toast({ title: `Moved to ${statusLabel(updated.status)}`, tone: "success" });
        })
        .catch(() => {
          replace(application);
          toast({ title: "Couldn't move this application", description: "Try again in a moment.", tone: "error" });
        })
        .finally(() => setMovingId(null));
    },
    [movingId, setJobStatus, toast],
  );

  const handleSave = useCallback(
    (input: { status: string; notes: string | null; next_step_at?: string | null }) => {
      if (!selected || saving || removing) return;
      setSaving(true);
      setJustSaved(false);
      setModalError(null);
      updateApplication(selected.job_id, input, activeProfileId())
        .then((updated) => {
          replace(updated);
          setJobStatus(updated.job_id, updated.status);
          setJustSaved(true);
        })
        .catch(() => {
          setModalError("Couldn't save your changes. Try again.");
        })
        .finally(() => {
          setSaving(false);
        });
    },
    [selected, saving, removing, setJobStatus],
  );

  const handleRemove = useCallback(() => {
    if (!selected || saving || removing) return;
    const target = selected;
    setRemoving(true);
    setModalError(null);
    const removed = () => {
      setItems((previous) => previous.filter((item) => item.id !== target.id));
      setJobStatus(target.job_id, null);
      setSelectedId(null);
      toast({ title: "Removed from your tracker", tone: "success" });
    };
    deleteApplication(target.job_id, activeProfileId())
      .then(removed)
      .catch((error) => {
        // 404: it was already gone (another tab, say), so the board just catches up.
        if (error instanceof ApiError && error.status === 404) removed();
        else setModalError("Couldn't remove this application. Try again.");
      })
      .finally(() => setRemoving(false));
  }, [selected, saving, removing, setJobStatus, toast]);

  return (
    <AppShell title="Applications">
      {/* Summary */}
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="card min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
            <dt className="text-xs font-medium text-fog sm:text-sm">{tile.label}</dt>
            <dd className="mt-1 text-2xl font-semibold leading-none tracking-tight text-zinc-50 sm:text-[28px]">
              {status === "loading" ? "—" : <CountUp value={tile.value} className="normal-nums" />}
            </dd>
            <dd className="mt-1.5 text-[11px] text-fog-dim max-sm:line-clamp-2 max-sm:leading-snug sm:truncate sm:text-xs">{tile.hint}</dd>
          </div>
        ))}
      </dl>

      {status === "loading" ? (
        <div className={`mt-6 ${BOARD_GRID}`} aria-label="Loading applications">
          {BOARD_COLUMNS.map((column) => (
            <div key={column.id} className="rounded-2xl bg-ink-850 p-2">
              <Skeleton className="m-1.5 h-4 w-20" />
              <Skeleton className="mt-2 h-24 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : status === "error" ? (
        <div role="alert" className="card mt-6 flex flex-col items-center px-6 py-12 text-center">
          <h2 className="text-base font-semibold">Couldn&apos;t load your applications</h2>
          <p className="mt-1.5 max-w-sm text-sm text-fog">The API isn&apos;t responding. Make sure the backend is running, then retry.</p>
          <button type="button" onClick={load} className="btn-ghost mt-5">
            <RefreshIcon size={15} /> Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="card mt-6 flex flex-col items-center border-dashed px-6 py-14 text-center shadow-none">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/[0.14] text-accent-soft">
            <ApplicationsIcon size={20} />
          </span>
          <h2 className="mt-4 text-base font-semibold">Your board is empty</h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-fog">
            After you apply somewhere, press <span className="font-medium text-zinc-200">&ldquo;I&apos;ve applied, track it&rdquo;</span> on the
            job&apos;s page (or <span className="font-medium text-zinc-200">Mark applied</span> on a saved job). It shows up here, and you
            move it along as you hear back.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/jobs?rec=APPLY" className="btn-primary">
              Jobs the AI says to apply to
            </Link>
            <Link href="/saved" className="btn-ghost">
              Your saved jobs
            </Link>
          </div>
        </div>
      ) : (
        <div className={`mt-6 ${BOARD_GRID}`}>
          {BOARD_COLUMNS.map((column) => {
            const cards = groups[column.id] ?? [];
            return (
              <section key={column.id} aria-labelledby={`column-${column.id}`} className="flex min-w-0 flex-col rounded-2xl bg-ink-850 p-2">
                <h2 id={`column-${column.id}`} className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-sm font-semibold text-zinc-100">
                  <StatusDot status={column.statuses[0]} className="h-2 w-2" />
                  {column.label}
                  <span className="ml-auto rounded-md bg-ink-900 px-1.5 text-xs font-medium tabular-nums text-fog">{cards.length}</span>
                </h2>
                <div className="flex flex-1 flex-col gap-2">
                  {cards.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-fog-dim">Nothing here</p>
                  ) : (
                    cards.map((application) => (
                      <BoardCard
                        key={application.id}
                        application={application}
                        showStatus={column.statuses.length > 1}
                        moving={movingId === application.id}
                        onMove={(next) => move(application, next)}
                        onOpen={() => {
                          setModalError(null);
                          setJustSaved(false);
                          setSelectedId(application.id);
                        }}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {selected ? (
        <ApplicationModal
          key={selected.id}
          application={selected}
          saving={saving}
          saveState={justSaved && !saving ? "saved" : "idle"}
          error={modalError}
          supportsNextStep={supportsNextStep}
          removing={removing}
          onRemove={handleRemove}
          onClose={() => {
            if (!saving && !removing) {
              setSelectedId(null);
              setModalError(null);
              setJustSaved(false);
            }
          }}
          onSave={handleSave}
        />
      ) : null}
    </AppShell>
  );
}
