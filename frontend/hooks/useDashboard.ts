"use client";

// Dashboard data hook: parallel, abortable fetches with per-endpoint
// fallbacks. A stat the API cannot provide renders as "—", never a fake
// number. Only when every core data source fails does the dashboard error.
//
// Insights (charts, locations, skills…) load separately for the chosen
// period. Switching the period keeps the previous numbers on screen (dimmed
// via `refreshing`) until the new ones arrive: no skeleton flash.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getApplications,
  getInsights,
  getJobs,
  getMatches,
  getRankings,
} from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import type { InsightsResponse } from "@/types/insights";
import type { RankedJob } from "@/types/job";

export interface DashboardStats {
  opportunities: number | null;
  analyzed: number | null;
  topMatches: number | null;
  applications: number | null;
}

export type DashboardStatus = "loading" | "ready" | "error";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export interface DashboardState {
  status: DashboardStatus;
  stats: DashboardStats;
  /** Every eligible ranked job (best first); `topJobs` is the first five. */
  rankedJobs: RankedJob[];
  topJobs: RankedJob[];
  rankingsFailed: boolean;
  days: Period;
  setDays: (days: Period) => void;
  insights: InsightsResponse | null;
  insightsStatus: DashboardStatus;
  /** True while a newer period's insights are loading over the old ones. */
  refreshing: boolean;
  reload: () => void;
}

function countOrNull(
  result: PromiseSettledResult<{ count: number }>,
): number | null {
  return result.status === "fulfilled" ? result.value.count : null;
}

export function useDashboard(): DashboardState {
  const [status, setStatus] = useState<DashboardStatus>("loading");
  const [stats, setStats] = useState<DashboardStats>({
    opportunities: null,
    analyzed: null,
    topMatches: null,
    applications: null,
  });
  const [rankedJobs, setRankedJobs] = useState<RankedJob[]>([]);
  const [rankingsFailed, setRankingsFailed] = useState(false);
  const requestId = useRef(0);

  const [days, setDays] = useState<Period>(30);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsStatus, setInsightsStatus] = useState<DashboardStatus>("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [insightsKey, setInsightsKey] = useState(0);
  const insightsRequest = useRef(0);
  const hasInsights = useRef(false);

  const load = useCallback(() => {
    const current = ++requestId.current;
    const controller = new AbortController();
    setStatus("loading");

    (async () => {
      const [jobs, matches, rankings, applications] = await Promise.allSettled([
        getJobs({ limit: 1, offset: 0 }),
        getMatches(DEFAULT_PROFILE_ID, { limit: 1, offset: 0 }),
        // Latest-feed eligibility: the dashboard surfaces only fresh,
        // geography-fit, role-fit matches (ineligible rows never render
        // as verified-new opportunities).
        getRankings(DEFAULT_PROFILE_ID, { limit: 100, eligibleOnly: true }),
        getApplications(DEFAULT_PROFILE_ID, { limit: 1, offset: 0 }),
      ]);
      if (current !== requestId.current || controller.signal.aborted) return;

      const allFailed =
        jobs.status === "rejected" &&
        matches.status === "rejected" &&
        rankings.status === "rejected" &&
        applications.status === "rejected";
      if (allFailed) {
        setStatus("error");
        return;
      }

      const ranked =
        rankings.status === "fulfilled" ? rankings.value.items : [];
      setRankingsFailed(rankings.status === "rejected");
      setStats({
        opportunities: countOrNull(jobs),
        analyzed: countOrNull(matches),
        topMatches:
          rankings.status === "fulfilled"
            ? ranked.filter((job) => job.recommendation === "APPLY").length
            : null,
        applications: countOrNull(applications),
      });
      setRankedJobs(ranked);
      setStatus("ready");
    })().catch(() => {
      if (current === requestId.current) setStatus("error");
    });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const cleanup = load();
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Insights for the chosen period.
  useEffect(() => {
    const current = ++insightsRequest.current;
    setRefreshing(true);
    if (!hasInsights.current) setInsightsStatus("loading");
    getInsights(days)
      .then((data) => {
        if (current !== insightsRequest.current) return;
        hasInsights.current = true;
        setInsights(data);
        setInsightsStatus("ready");
      })
      .catch(() => {
        if (current !== insightsRequest.current) return;
        // Keep showing the last good numbers if we have them.
        if (!hasInsights.current) setInsightsStatus("error");
      })
      .finally(() => {
        if (current === insightsRequest.current) setRefreshing(false);
      });
  }, [days, insightsKey]);

  const reload = useCallback(() => {
    load();
    setInsightsKey((key) => key + 1);
  }, [load]);

  return {
    status,
    stats,
    rankedJobs,
    topJobs: rankedJobs.slice(0, 5),
    rankingsFailed,
    days,
    setDays,
    insights,
    insightsStatus,
    refreshing,
    reload,
  };
}
