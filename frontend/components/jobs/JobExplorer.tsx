"use client";

// Job Explorer: server-side search, filters, sorting, and pagination over
// GET /api/jobs. The browser only ever holds one page — filtering and
// sorting happen in PostgreSQL. URL holds the full state (shareable,
// refresh-safe, back/forward friendly).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ActiveFilters, type ActiveFilter } from "@/components/jobs/ActiveFilters";
import { JobFilters, type FilterValues } from "@/components/jobs/JobFilters";
import { JobPagination } from "@/components/jobs/JobPagination";
import { JobCard, toJobCardData } from "@/components/JobCard";
import { BriefcaseIcon, RefreshIcon } from "@/components/ui/icons";
import { JobCardSkeleton } from "@/components/ui/Skeleton";
import { useSavedJobs } from "@/components/saved/SavedJobsContext";
import { useApplicationStatus } from "@/components/applications/ApplicationStatusContext";
import { getJobs, getProfile } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import {
  EMPLOYMENT_OPTIONS,
  EXPLORER_PAGE_SIZE,
  LOCATION_OPTIONS,
  RECOMMENDATION_OPTIONS,
  ROLE_OPTIONS,
  optionLabel,
} from "@/lib/filters";
import { cn } from "@/lib/utils";
import type { JobListItem, JobSort } from "@/types/job";

const DEFAULTS: FilterValues & { sort: JobSort; page: number } = {
  q: "",
  role: "",
  location: "",
  remote: "all",
  match: "",
  trust: "",
  rec: "",
  employment: "",
  sort: "match",
  page: 1,
};

function readState(params: URLSearchParams): typeof DEFAULTS {
  const sort = params.get("sort");
  const page = Math.max(1, parseInt(params.get("page") ?? "1", 10) || 1);
  return {
    q: params.get("q") ?? "",
    role: params.get("role") ?? "",
    location: params.get("location") ?? "",
    remote: params.get("remote") ?? "all",
    match: params.get("match") ?? "",
    trust: params.get("trust") ?? "",
    rec: params.get("rec") ?? "",
    employment: params.get("employment") ?? "",
    sort: sort === "trust" || sort === "newest" ? sort : "match",
    page,
  };
}

function writeParams(state: typeof DEFAULTS): string {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.role) params.set("role", state.role);
  if (state.location) params.set("location", state.location);
  if (state.remote !== "all") params.set("remote", state.remote);
  if (state.match) params.set("match", state.match);
  if (state.trust) params.set("trust", state.trust);
  if (state.rec) params.set("rec", state.rec);
  if (state.employment) params.set("employment", state.employment);
  if (state.sort !== "match") params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function JobExplorer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [state, setState] = useState<typeof DEFAULTS>(() => readState(searchParams));
  const [items, setItems] = useState<JobListItem[]>([]);
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [roleOptions, setRoleOptions] = useState<string[]>(ROLE_OPTIONS);
  const [locationOptions, setLocationOptions] = useState<string[]>(LOCATION_OPTIONS);
  const { savedIds, pendingId, error: saveError, toggleSave } = useSavedJobs();
  const { statusByJobId } = useApplicationStatus();
  const requestId = useRef(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Profile-driven filter options (falls back to presentation lists).
  useEffect(() => {
    getProfile(DEFAULT_PROFILE_ID)
      .then((profile) => {
        const roles = profile.target_roles
          .map((entry) => entry.role_name.trim())
          .filter(Boolean);
        const locations = profile.target_locations
          .map((entry) => entry.location_name.trim())
          .filter(Boolean);
        if (roles.length > 0) setRoleOptions(roles);
        if (locations.length > 0) setLocationOptions(locations);
      })
      .catch(() => {
        // Fallbacks already in place — filters stay usable offline-ish.
      });
  }, []);

  // Fetch exactly one page per committed state (no client-side filtering).
  useEffect(() => {
    const current = ++requestId.current;
    const controller = new AbortController();
    setRefreshing(true);
    const { q, role, location, remote, match, trust, rec, employment, sort, page } = state;
    getJobs({
      limit: EXPLORER_PAGE_SIZE,
      offset: (page - 1) * EXPLORER_PAGE_SIZE,
      profileId: DEFAULT_PROFILE_ID,
      search: q || undefined,
      role: role || undefined,
      location: location === "Remote" ? undefined : location || undefined,
      remote: location === "Remote" ? true : remote === "all" ? undefined : remote === "remote",
      minMatch: match ? Number(match) : undefined,
      minTrust: trust ? Number(trust) : undefined,
      recommendation: rec || undefined,
      employmentType: employment || undefined,
      sort,
    })
      .then((response) => {
        if (current !== requestId.current || controller.signal.aborted) return;
        setItems(response.items);
        setCount(response.count);
        setStatus("ready");
        setRefreshing(false);
      })
      .catch(() => {
        if (current !== requestId.current || controller.signal.aborted) return;
        setStatus("error");
        setRefreshing(false);
      });
    return () => controller.abort();
  }, [state]);

  const commit = useCallback(
    (patch: Partial<typeof DEFAULTS>, resetPage: boolean) => {
      setState((previous) => {
        const next = {
          ...previous,
          ...patch,
          page: resetPage ? 1 : (patch.page ?? previous.page),
        };
        router.replace(`${pathname}${writeParams(next)}`, { scroll: false });
        return next;
      });
    },
    [pathname, router],
  );

  // URL holds the full state; the state initializes from the URL, so no
  // initial push is needed (deep links stay intact).

  const goPage = useCallback(
    (page: number) => {
      commit({ page }, false);
      resultsRef.current?.scrollIntoView({ block: "start" });
    },
    [commit],
  );

  const activeFilters: ActiveFilter[] = useMemo(() => {
    const list: ActiveFilter[] = [];
    const remove = (patch: Partial<typeof DEFAULTS>) => () => commit(patch, true);
    if (state.q) list.push({ key: "q", label: `“${state.q}”`, onRemove: remove({ q: "" }) });
    if (state.role) list.push({ key: "role", label: state.role, onRemove: remove({ role: "" }) });
    if (state.location)
      list.push({ key: "location", label: state.location, onRemove: remove({ location: "" }) });
    if (state.remote !== "all")
      list.push({
        key: "remote",
        label: state.remote === "remote" ? "Remote" : "On-site",
        onRemove: remove({ remote: "all" }),
      });
    if (state.match) list.push({ key: "match", label: `Match ${state.match}+`, onRemove: remove({ match: "" }) });
    if (state.trust) list.push({ key: "trust", label: `Trust ${state.trust}+`, onRemove: remove({ trust: "" }) });
    if (state.rec)
      list.push({ key: "rec", label: `AI says ${optionLabel(RECOMMENDATION_OPTIONS, state.rec)}`, onRemove: remove({ rec: "" }) });
    if (state.employment)
      list.push({
        key: "employment",
        label: optionLabel(EMPLOYMENT_OPTIONS, state.employment),
        onRemove: remove({ employment: "" }),
      });
    // Sort is always visible in the filter card, so it gets no chip.
    return list;
  }, [state, commit]);

  const clearAll = useCallback(() => {
    commit(
      { q: "", role: "", location: "", remote: "all", match: "", trust: "", rec: "", employment: "", sort: "match" },
      true,
    );
  }, [commit]);

  const totalPages = Math.max(1, Math.ceil(count / EXPLORER_PAGE_SIZE));
  const hasActiveFilters = activeFilters.length > 0;

  return (
    <div>
      {/* The page title and description live in the shared header. */}
      <JobFilters
        values={state}
        onChange={(patch) => commit(patch, true)}
        sort={state.sort}
        onSort={(sort) => commit({ sort }, true)}
        roleOptions={roleOptions}
        locationOptions={locationOptions}
      />

      <div ref={resultsRef} className="mt-5 scroll-mt-20">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-fog" aria-live="polite">
            {status === "loading" && items.length === 0 ? (
              "Loading jobs…"
            ) : (
              <>
                <span className="text-base font-semibold tabular-nums text-zinc-50">{count.toLocaleString("en-IN")}</span>{" "}
                {count === 1 ? "job" : "jobs"}
                {totalPages > 1 ? ` · page ${state.page} of ${totalPages}` : null}
                {refreshing ? <span className="text-fog-dim"> · updating…</span> : null}
              </>
            )}
          </p>
          <ActiveFilters filters={activeFilters} onClearAll={clearAll} />
        </div>

        {status === "loading" && items.length === 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2" aria-label="Loading jobs">
            {[0, 1, 2, 3].map((key) => (
              <JobCardSkeleton key={key} />
            ))}
          </div>
        ) : status === "error" ? (
          <div role="alert" className="card mt-4 flex flex-col items-center px-6 py-12 text-center">
            <h3 className="text-base font-semibold tracking-tight">Couldn&apos;t load jobs</h3>
            <p className="mt-1.5 max-w-sm text-sm text-fog">The API isn&apos;t responding. Make sure the backend is running, then retry.</p>
            <button type="button" onClick={() => commit({}, false)} className="btn-ghost mt-5">
              <RefreshIcon size={15} /> Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="card mt-4 flex flex-col items-center border-dashed px-6 py-14 text-center shadow-none">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/[0.12] text-accent-soft">
              <BriefcaseIcon size={18} />
            </span>
            <h3 className="mt-4 text-base font-semibold tracking-tight">
              {hasActiveFilters ? "No jobs match these filters" : "No jobs yet"}
            </h3>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog">
              {hasActiveFilters
                ? "Try a different search, or loosen a filter or two."
                : "Jobs are collected with every email digest (8 AM and 7 PM), so check back after the next run."}
            </p>
            {hasActiveFilters ? (
              <button type="button" onClick={clearAll} className="btn-ghost mt-5">
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className={cn("mt-4 grid grid-cols-1 gap-4 transition-opacity xl:grid-cols-2", refreshing && "opacity-60")}>
              {items.map((item) => (
                <JobCard
                  key={item.id}
                  job={toJobCardData(item)}
                  saved={savedIds.has(item.id)}
                  savePending={pendingId === item.id}
                  saveError={pendingId === item.id ? saveError : null}
                  onToggleSave={() => toggleSave(item.id)}
                  applicationStatus={statusByJobId.get(item.id) ?? null}
                />
              ))}
            </div>
            <div className="mt-6">
              <JobPagination page={state.page} totalPages={totalPages} onPage={goPage} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
