"use client";

// Filter card for the job explorer. Top line: search and sort. Below it the
// filters people use most as one-tap buttons (work mode, recommendation,
// minimum match); role, location, trust and job type sit behind
// "More filters". On phones the one-tap buttons sit behind it too (the
// button is called "Filters" there and counts every filter in use), so the
// jobs start on the first screen. Every control is a labelled native element
// or a radio group, so the whole card works from the keyboard.
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { ChevronDownIcon, SearchIcon, SlidersIcon } from "@/components/ui/icons";
import {
  EMPLOYMENT_OPTIONS,
  MATCH_OPTIONS,
  RECOMMENDATION_OPTIONS,
  REMOTE_OPTIONS,
  SORT_OPTIONS,
  TRUST_OPTIONS,
} from "@/lib/filters";
import { cn } from "@/lib/utils";
import type { JobSort } from "@/types/job";

export interface FilterValues {
  q: string;
  role: string;
  location: string;
  remote: string;
  match: string;
  trust: string;
  rec: string;
  employment: string;
}

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-900 px-3 py-2 text-sm text-zinc-200 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20";

function SearchInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
  }, [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onCommit(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text, value, onCommit]);

  return (
    <form
      role="search"
      aria-label="Job search"
      className="relative min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        onCommit(text.trim());
      }}
    >
      <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fog-dim" />
      <input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search jobs, skills, companies…"
        aria-label="Search jobs, skills, companies"
        maxLength={100}
        className={cn(fieldClass, "py-2.5 pl-9 placeholder:text-fog-dim")}
      />
    </form>
  );
}

function QuickFilter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
      <span className="shrink-0 text-xs font-medium text-fog">{label}</span>
      {children}
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-fog">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass}>
        {options.map((option) => (
          <option key={option.value || "any"} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function JobFilters({
  values,
  onChange,
  sort,
  onSort,
  roleOptions,
  locationOptions,
}: {
  values: FilterValues;
  onChange: (patch: Partial<FilterValues>) => void;
  sort: JobSort;
  onSort: (sort: JobSort) => void;
  roleOptions: string[];
  locationOptions: string[];
}) {
  const moreActive = [values.role, values.location, values.trust, values.employment].filter(Boolean).length;
  const quickActive = [values.remote && values.remote !== "all", values.rec, values.match].filter(Boolean).length;
  // Opens by itself when a deep link already uses one of the hidden filters.
  const [moreOpen, setMoreOpen] = useState(moreActive > 0);

  return (
    <section aria-label="Filter jobs" className="card space-y-4 p-4 sm:p-5">
      {/* Search · sort · more */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchInput value={values.q} onCommit={(q) => onChange({ q })} />
        <div className="flex items-center gap-2.5">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-fog sm:flex-none">
            Sort
            <select
              value={sort}
              onChange={(event) => onSort(event.target.value as JobSort)}
              className={cn(fieldClass, "w-auto min-w-0 flex-1 py-2.5 sm:flex-none")}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-controls="more-job-filters"
            className={cn("btn-ghost shrink-0 py-2.5", moreOpen && "border-accent/50 bg-accent/[0.08]")}
          >
            <SlidersIcon size={15} />
            <span className="sm:hidden">Filters</span>
            <span className="hidden sm:inline">More filters</span>
            {moreActive + quickActive > 0 ? (
              <span className="rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-accent-ink sm:hidden">
                {moreActive + quickActive}
              </span>
            ) : null}
            {moreActive > 0 ? (
              <span className="hidden rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-accent-ink sm:inline">
                {moreActive}
              </span>
            ) : null}
            <ChevronDownIcon size={14} className={cn("transition-transform", moreOpen && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* One-tap filters (on phones only while the filters are open) */}
      <div className={cn("flex-wrap items-start gap-x-6 gap-y-3 sm:flex sm:items-center", moreOpen ? "flex" : "hidden")}>
        <QuickFilter label="Work mode">
          <Segmented
            label="Work mode"
            layoutId="jobs-work-mode"
            size="sm"
            options={REMOTE_OPTIONS}
            value={values.remote}
            onChange={(remote) => onChange({ remote })}
          />
        </QuickFilter>
        <QuickFilter label="AI says">
          <Segmented
            label="AI recommendation"
            layoutId="jobs-recommendation"
            size="sm"
            options={RECOMMENDATION_OPTIONS}
            value={values.rec}
            onChange={(rec) => onChange({ rec })}
          />
        </QuickFilter>
        <QuickFilter label="Match">
          <Segmented
            label="Minimum match score"
            layoutId="jobs-match"
            size="sm"
            options={MATCH_OPTIONS}
            value={values.match}
            onChange={(match) => onChange({ match })}
          />
        </QuickFilter>
      </div>

      {/* Everything else */}
      <AnimatePresence initial={false}>
        {moreOpen ? (
          <motion.div
            id="more-job-filters"
            key="more"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-1 gap-3 border-t border-line-soft pt-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
              <SelectField
                id="filter-role"
                label="Role"
                value={values.role}
                onChange={(role) => onChange({ role })}
                options={[{ value: "", label: "Any role" }, ...roleOptions.map((role) => ({ value: role, label: role }))]}
              />
              <SelectField
                id="filter-location"
                label="Location"
                value={values.location}
                onChange={(location) => onChange({ location })}
                options={[
                  { value: "", label: "Any location" },
                  ...locationOptions.map((location) => ({ value: location, label: location })),
                ]}
              />
              <SelectField
                id="filter-trust"
                label="Trust score"
                value={values.trust}
                onChange={(trust) => onChange({ trust })}
                options={TRUST_OPTIONS}
              />
              <SelectField
                id="filter-employment"
                label="Job type"
                value={values.employment}
                onChange={(employment) => onChange({ employment })}
                options={EMPLOYMENT_OPTIONS}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
