"use client";

// Latest hiring news + "unread" tracking, shared by the sidebar badge, the
// dashboard widget and the News page. "Unread" = first seen after the user's
// last visit to /news (kept in localStorage; nothing is stored server-side).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getNews } from "@/lib/api";
import type { NewsItem } from "@/types/news";

const SEEN_KEY = "jh-news-seen-at";
const FIRST_VISIT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // first visit: last 3 days count as new

interface NewsState {
  latest: NewsItem[];
  status: "loading" | "ready" | "error";
  unreadCount: number;
  /** Items first seen after this moment are "new" for the current visit. */
  seenBefore: number;
  isNew: (item: NewsItem) => boolean;
  markAllSeen: () => void;
  reload: () => void;
}

const NewsContext = createContext<NewsState | null>(null);

function readSeen(): number | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function firstSeen(item: NewsItem): number {
  const value = item.first_seen_at ? Date.parse(item.first_seen_at) : NaN;
  return Number.isFinite(value) ? value : 0;
}

export function NewsProvider({ children }: { children: React.ReactNode }) {
  const [latest, setLatest] = useState<NewsItem[]>([]);
  const [status, setStatus] = useState<NewsState["status"]>("loading");
  const [seenBefore, setSeenBefore] = useState<number>(() => Date.now() - FIRST_VISIT_WINDOW_MS);
  const [lastSeenStored, setLastSeenStored] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  // Reads the previous visit's timestamp once. Called from the effect below and
  // from markAllSeen: the News page's effect runs before this provider's
  // (children first), so markAllSeen must capture the old value before
  // overwriting it, or nothing would ever show as new.
  const initialized = useRef(false);
  const initSeen = useCallback(() => {
    if (initialized.current) return;
    initialized.current = true;
    const stored = readSeen();
    setLastSeenStored(stored);
    if (stored !== null) setSeenBefore(stored);
  }, []);

  useEffect(() => {
    initSeen();
  }, [initSeen]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getNews({ days: 30, limit: 50 }, controller.signal)
      .then((response) => {
        setLatest(response.items);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [tick]);

  const markAllSeen = useCallback(() => {
    initSeen();
    const now = Date.now();
    try {
      localStorage.setItem(SEEN_KEY, String(now));
    } catch {
      // storage unavailable: the badge simply resets next visit
    }
    setLastSeenStored(now);
    // seenBefore stays as it was, so this visit still highlights what was new.
  }, [initSeen]);

  const unreadCount = useMemo(() => {
    const threshold = lastSeenStored ?? Date.now() - FIRST_VISIT_WINDOW_MS;
    return latest.filter((item) => firstSeen(item) > threshold).length;
  }, [latest, lastSeenStored]);

  const isNew = useCallback((item: NewsItem) => firstSeen(item) > seenBefore, [seenBefore]);
  const reload = useCallback(() => setTick((value) => value + 1), []);

  const value = useMemo(
    () => ({ latest, status, unreadCount, seenBefore, isNew, markAllSeen, reload }),
    [latest, status, unreadCount, seenBefore, isNew, markAllSeen, reload],
  );
  return <NewsContext.Provider value={value}>{children}</NewsContext.Provider>;
}

export function useNews(): NewsState {
  const state = useContext(NewsContext);
  if (state === null) throw new Error("useNews must be used inside NewsProvider");
  return state;
}
