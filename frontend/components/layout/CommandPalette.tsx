"use client";

// Ctrl+K / ⌘K quick search: live job results from the API, pages, and
// actions (theme switch, full search). Arrow keys + Enter, Esc closes.
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { NAV } from "@/components/layout/routes";
import { useTheme } from "@/components/providers/ThemeProvider";
import { ArrowRightIcon, BriefcaseIcon, MoonIcon, SearchIcon, SunIcon } from "@/components/ui/icons";
import { getJobs } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { JobListItem } from "@/types/job";

interface PaletteItem {
  id: string;
  group: "Jobs" | "Pages" | "Actions";
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Reset + focus each time it opens.
  useEffect(() => {
    if (open) {
      setQuery("");
      setJobs([]);
      setCursor(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  // Debounced live job search.
  useEffect(() => {
    const term = query.trim();
    if (!open || term.length < 2) {
      setJobs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      getJobs({ search: term, limit: 6, sort: "match" })
        .then((response) => setJobs(response.items))
        .catch(() => setJobs([]))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, open]);

  const items = useMemo<PaletteItem[]>(() => {
    const term = query.trim().toLowerCase();
    const go = (href: string) => () => {
      router.push(href);
      onClose();
    };
    const list: PaletteItem[] = jobs.map((job) => ({
      id: `job-${job.id}`,
      group: "Jobs",
      label: job.title,
      hint: [job.company, job.location].filter(Boolean).join(" · "),
      icon: <BriefcaseIcon size={16} />,
      run: go(`/jobs/${job.id}`),
    }));
    for (const entry of NAV) {
      if (!entry.href) continue;
      if (term && !`${entry.label} ${entry.description}`.toLowerCase().includes(term)) continue;
      const Icon = entry.icon;
      list.push({
        id: `page-${entry.href}`,
        group: "Pages",
        label: entry.label,
        hint: entry.description,
        icon: <Icon size={16} />,
        run: go(entry.href),
      });
    }
    if (term) {
      list.push({
        id: "search-all",
        group: "Actions",
        label: `Search all jobs for “${query.trim()}”`,
        icon: <SearchIcon size={16} />,
        run: go(`/jobs?q=${encodeURIComponent(query.trim())}`),
      });
    }
    if (!term || "theme dark light mode".includes(term)) {
      list.push({
        id: "theme",
        group: "Actions",
        label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
        icon: theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />,
        run: () => {
          toggleTheme();
          onClose();
        },
      });
    }
    return list;
  }, [jobs, query, router, onClose, theme, toggleTheme]);

  useEffect(() => {
    setCursor((value) => Math.min(value, Math.max(0, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((value) => (items.length ? (value + 1) % items.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((value) => (items.length ? (value - 1 + items.length) % items.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[cursor]?.run();
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  let lastGroup = "";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-ink-900 shadow-pop"
            onKeyDown={onKeyDown}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <SearchIcon size={17} className="shrink-0 text-fog-dim" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCursor(0);
                }}
                placeholder="Search jobs, companies, skills or pages…"
                aria-label="Search"
                className="h-12 w-full bg-transparent text-[15px] text-zinc-100 outline-none placeholder:text-fog-dim"
              />
              {loading && (
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
              )}
              <kbd className="rounded-md border border-line bg-ink-850 px-1.5 py-0.5 text-[11px] text-fog">Esc</kbd>
            </div>
            <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-fog">
                  {loading ? "Searching…" : "Nothing found. Try another word."}
                </p>
              ) : (
                items.map((item, index) => {
                  const header = item.group !== lastGroup ? item.group : null;
                  lastGroup = item.group;
                  return (
                    <div key={item.id}>
                      {header && (
                        <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-fog-dim">
                          {header}
                        </p>
                      )}
                      <button
                        type="button"
                        data-index={index}
                        onMouseEnter={() => setCursor(index)}
                        onClick={item.run}
                        className={cn(
                          "relative flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                          index === cursor ? "text-zinc-50" : "text-zinc-200",
                        )}
                      >
                        {index === cursor && (
                          <motion.span
                            layoutId="palette-cursor"
                            className="absolute inset-0 rounded-md bg-ink-800"
                            transition={{ type: "spring", stiffness: 520, damping: 38 }}
                          />
                        )}
                        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-ink-850 text-fog">
                          {item.icon}
                        </span>
                        <span className="relative min-w-0 flex-1">
                          <span className="block truncate font-medium">{item.label}</span>
                          {item.hint ? <span className="block truncate text-xs text-fog">{item.hint}</span> : null}
                        </span>
                        {index === cursor && <ArrowRightIcon size={14} className="relative text-fog" />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-fog-dim">
              <span><kbd className="font-sans font-semibold text-fog">↑ ↓</kbd> move</span>
              <span><kbd className="font-sans font-semibold text-fog">Enter</kbd> open</span>
              <span><kbd className="font-sans font-semibold text-fog">Esc</kbd> close</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
