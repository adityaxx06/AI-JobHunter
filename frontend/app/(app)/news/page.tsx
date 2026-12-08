"use client";

// Hiring news: internship drives, fresher hiring and hiring challenges the
// worker collected (and Gemini checked). Search, type/company/period filters,
// a Today / Yesterday / This week / Earlier timeline and "load more".
// Opening this page marks news as seen (clears the sidebar badge); the NEW
// tags stay visible for the rest of this visit.
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { NewsCard } from "@/components/news/NewsCard";
import { useNews } from "@/components/providers/NewsProvider";
import { AlertIcon, BuildingIcon, CloseIcon, NewsIcon, RefreshIcon, SearchIcon } from "@/components/ui/icons";
import { CountUp, Stagger, StaggerItem } from "@/components/ui/motion";
import { Segmented } from "@/components/ui/Segmented";
import { NewsCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { getNews } from "@/lib/api";
import { NEWS_TYPES, groupByRecency } from "@/lib/news";
import { cn } from "@/lib/utils";
import type { NewsFacet, NewsItem, OpportunityType } from "@/types/news";

const PAGE_SIZE = 20;
const PERIODS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

type Status = "loading" | "ready" | "error";

export default function NewsPage() {
  const { isNew, markAllSeen } = useNews();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<OpportunityType | "">("");
  const [company, setCompany] = useState("");
  const [days, setDays] = useState(30);

  const [items, setItems] = useState<NewsItem[]>([]);
  const [total, setTotal] = useState(0);
  const [facets, setFacets] = useState<{ companies: NewsFacet[]; types: NewsFacet[] }>({ companies: [], types: [] });
  const [status, setStatus] = useState<Status>("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    markAllSeen();
  }, [markAllSeen]);

  // Debounce typing so every keystroke doesn't hit the API.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = useMemo(
    () => ({ search: query || undefined, company: company || undefined, type: type || undefined, days }),
    [query, company, type, days],
  );

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getNews({ ...filters, limit: PAGE_SIZE, offset: 0 }, controller.signal)
      .then((response) => {
        setItems(response.items);
        setTotal(response.count);
        setFacets(response.facets);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [filters, tick]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const response = await getNews({ ...filters, limit: PAGE_SIZE, offset: items.length });
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...response.items.filter((item) => !seen.has(item.id))];
      });
      setTotal(response.count);
    } catch {
      toast({ title: "Couldn't load more news", description: "Check that the API is running, then try again.", tone: "error" });
    } finally {
      setLoadingMore(false);
    }
  }, [filters, items.length, toast]);

  const typeCounts = useMemo(() => new Map(facets.types.map((facet) => [facet.name, facet.count])), [facets.types]);
  const periodTotal = facets.types.reduce((sum, facet) => sum + facet.count, 0);
  const newCount = items.filter(isNew).length;
  const groups = useMemo(() => groupByRecency(items), [items]);
  const hasFilters = Boolean(query || type || company);
  const companyChips = useMemo(() => {
    const top = facets.companies.slice(0, 12);
    if (company && !top.some((facet) => facet.name === company)) top.unshift({ name: company, count: 0 });
    return top;
  }, [facets.companies, company]);

  function clearFilters() {
    setSearch("");
    setQuery("");
    setType("");
    setCompany("");
  }

  return (
    <AppShell title="Hiring news">
      {/* Summary (the page title and description live in the header) */}
      <dl className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Stories", value: periodTotal, hint: `in the last ${days} days` },
          { label: "Companies", value: facets.companies.length, hint: "announcing hiring" },
          { label: "New", value: newCount, hint: "since your last visit" },
        ].map((stat) => (
          <div key={stat.label} className="card min-w-0 px-3 py-3 sm:px-5 sm:py-4">
            <dt className="text-xs font-medium text-fog sm:text-sm">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-semibold leading-none tracking-tight text-zinc-50 sm:text-[28px]">
              {status === "loading" && stat.value === 0 ? "—" : <CountUp value={stat.value} className="normal-nums" />}
            </dd>
            <dd className="mt-1.5 text-[11px] text-fog-dim max-sm:line-clamp-2 max-sm:leading-snug sm:truncate sm:text-xs">{stat.hint}</dd>
          </div>
        ))}
      </dl>

      {/* Filters */}
      <section aria-label="Filter news" className="card mt-4 space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search hiring news</span>
            <SearchIcon size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fog-dim" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies or roles…"
              maxLength={100}
              className="w-full rounded-lg border border-line bg-ink-900 py-2 pl-9 pr-9 text-sm text-zinc-100 placeholder:text-fog-dim focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-fog-dim hover:text-zinc-100"
              >
                <CloseIcon size={14} />
              </button>
            ) : null}
          </label>
          <Segmented
            label="Period"
            layoutId="news-period"
            size="sm"
            options={PERIODS}
            value={days}
            onChange={setDays}
            className="self-start md:self-auto"
          />
        </div>

        <Segmented<OpportunityType | "">
          label="Type of news"
          layoutId="news-type"
          options={[
            { value: "", label: "All", count: periodTotal },
            ...NEWS_TYPES.map((entry) => ({ value: entry.value, label: entry.plural, count: typeCounts.get(entry.value) ?? 0 })),
          ]}
          value={type}
          onChange={setType}
          className="w-fit"
        />

        {companyChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by company">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-fog-dim">
              <BuildingIcon size={13} /> Companies
            </span>
            {companyChips.map((facet) => {
              const active = facet.name === company;
              return (
                <motion.button
                  key={facet.name}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  aria-pressed={active}
                  onClick={() => setCompany(active ? "" : facet.name)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-zinc-300 bg-zinc-100 text-ink-950"
                      : "border-line bg-ink-900 text-zinc-300 hover:bg-ink-800 hover:text-zinc-100",
                  )}
                >
                  {facet.name}
                  {facet.count > 0 ? <span className={cn("tabular-nums", active ? "text-ink-700" : "text-fog-dim")}>{facet.count}</span> : null}
                  {active ? <CloseIcon size={11} /> : null}
                </motion.button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Results */}
      <div className="mt-6">
        {status === "loading" ? (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {[0, 1, 2, 3].map((key) => (
              <NewsCardSkeleton key={key} />
            ))}
          </div>
        ) : status === "error" ? (
          <div role="alert" className="card flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-danger">
              <AlertIcon size={18} />
            </span>
            <h2 className="mt-4 text-base font-semibold">Couldn&apos;t load hiring news</h2>
            <p className="mt-1.5 max-w-sm text-sm text-fog">The API isn&apos;t responding. Make sure the backend is running, then retry.</p>
            <button type="button" onClick={() => setTick((value) => value + 1)} className="btn-ghost mt-5">
              <RefreshIcon size={15} /> Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="card flex flex-col items-center border-dashed px-6 py-12 text-center shadow-none">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-fog">
              <NewsIcon size={18} />
            </span>
            <h2 className="mt-4 text-base font-semibold">
              {hasFilters ? "No news matches these filters" : `No hiring news in the last ${days} days`}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog">
              {hasFilters
                ? "Try a different keyword, another type, or a longer period."
                : "News is collected with every email digest (8 AM and 7 PM), so check back after the next run."}
            </p>
            {hasFilters ? (
              <button type="button" onClick={clearFilters} className="btn-ghost mt-5">
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-fog" aria-live="polite">
              Showing <span className="font-semibold text-zinc-100">{items.length}</span> of{" "}
              <span className="font-semibold text-zinc-100">{total}</span> {total === 1 ? "story" : "stories"}
              {hasFilters ? (
                <button type="button" onClick={clearFilters} className="ml-3 font-medium text-zinc-200 underline-offset-2 hover:underline">
                  Clear filters
                </button>
              ) : null}
            </p>
            <div className="space-y-7">
              <AnimatePresence initial={false}>
                {groups.map((group) => (
                  <motion.section
                    key={group.label}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    aria-labelledby={`news-${group.label}`}
                  >
                    <h2
                      id={`news-${group.label}`}
                      className="flex items-center gap-2 text-sm font-semibold text-zinc-200"
                    >
                      {group.label}
                      <span className="text-xs font-normal text-fog-dim">{group.items.length}</span>
                      <span className="h-px flex-1 bg-line-soft" aria-hidden="true" />
                    </h2>
                    <Stagger className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-2">
                      {group.items.map((item) => (
                        <StaggerItem key={item.id} className="h-full min-w-0">
                          <NewsCard item={item} isNew={isNew(item)} />
                        </StaggerItem>
                      ))}
                    </Stagger>
                  </motion.section>
                ))}
              </AnimatePresence>
            </div>
            {items.length < total ? (
              <div className="mt-8 flex justify-center">
                <button type="button" onClick={loadMore} disabled={loadingMore} className="btn-ghost px-6 disabled:opacity-60">
                  {loadingMore ? <RefreshIcon size={15} className="animate-spin" /> : null}
                  {loadingMore ? "Loading…" : `Load more (${total - items.length} left)`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
