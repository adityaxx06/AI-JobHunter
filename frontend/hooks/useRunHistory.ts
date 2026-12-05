"use client";

// Recent daily runs for the sidebar and the dashboard. One shared copy for
// every component on the page, refreshed every 5 minutes and when the window
// regains focus, so the sidebar and the dashboard never disagree.
import { useEffect, useState } from "react";
import { getRuns } from "@/lib/api";
import type { RunEntry } from "@/types/runs";

export interface RunHistory {
  status: "loading" | "ready" | "error";
  runs: RunEntry[];
  /** False until the worker has written its first history entry. */
  available: boolean;
}

const REFRESH_MS = 5 * 60 * 1000;
const FRESH_MS = 60 * 1000;
const LOADING: RunHistory = { status: "loading", runs: [], available: false };

let cache: { at: number; value: RunHistory } | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<(value: RunHistory) => void>();

function publish(value: RunHistory) {
  cache = { at: Date.now(), value };
  listeners.forEach((listener) => listener(value));
}

function refresh(maxAgeMs: number): void {
  if (inflight || (cache && Date.now() - cache.at < maxAgeMs)) return;
  inflight = getRuns(10)
    .then((response) => publish({ status: "ready", runs: response.runs, available: response.available }))
    .catch(() =>
      // Keep the last good list if there was one; the header already says when the API is offline.
      publish(cache && cache.value.status === "ready" ? cache.value : { status: "error", runs: [], available: false }),
    )
    .finally(() => {
      inflight = null;
    });
}

export function useRunHistory(): RunHistory {
  const [value, setValue] = useState<RunHistory>(LOADING);

  useEffect(() => {
    listeners.add(setValue);
    if (cache) setValue(cache.value);
    refresh(FRESH_MS);
    const timer = window.setInterval(() => refresh(REFRESH_MS - 5000), REFRESH_MS);
    const onFocus = () => refresh(FRESH_MS);
    window.addEventListener("focus", onFocus);
    return () => {
      listeners.delete(setValue);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return value;
}
