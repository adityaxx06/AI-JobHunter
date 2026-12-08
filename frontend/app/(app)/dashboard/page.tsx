"use client";

// Main dashboard: a grid of widget cards.
//   Row 1  new jobs · recommended to apply · match quality (meter); one strip on phones
//   Row 2  top matches list | jobs-found chart + highlight tiles
//   Row 3  hiring news · where the jobs are · skills to learn
// The period switch at the top scopes every insight widget below it. Handles
// loading (skeletons), error (retry), empty and populated states.
// Client-rendered so `next build` never needs the API.
import { AppShell } from "@/components/layout/AppShell";
import { DashboardError } from "@/components/dashboard/DashboardError";
import { HighlightTiles, LocationBars, NewsSummary, SkillsToLearn } from "@/components/dashboard/InsightWidgets";
import { JobsFoundChart } from "@/components/dashboard/JobsFoundChart";
import { ApplyReadyCard, KpiStrip, MatchQualityCard, NewJobsCard } from "@/components/dashboard/KpiCards";
import { RecentRuns } from "@/components/dashboard/RecentRuns";
import { TopMatchesList } from "@/components/dashboard/TopMatchesList";
import { WidgetEmpty } from "@/components/dashboard/Widget";
import { Segmented } from "@/components/ui/Segmented";
import { Skeleton } from "@/components/ui/Skeleton";
import { PERIODS, type Period, useDashboard } from "@/hooks/useDashboard";
import { cn } from "@/lib/utils";

const PERIOD_OPTIONS = PERIODS.map((days) => ({ value: days, label: `${days} days` }));

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("card p-5", className)} aria-hidden="true">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-2 h-3 w-40" />
      <Skeleton className="mt-6 h-10 w-24" />
      <Skeleton className="mt-4 h-3 w-2/3" />
    </div>
  );
}

export default function DashboardPage() {
  const { status, stats, rankedJobs, topJobs, rankingsFailed, days, setDays, insights, insightsStatus, refreshing, reload } =
    useDashboard();

  if (status === "error" && insightsStatus === "error") {
    return (
      <AppShell title="Dashboard">
        <DashboardError onRetry={reload} />
      </AppShell>
    );
  }

  const loading = insightsStatus === "loading" || !insights;

  return (
    <AppShell title="Dashboard">
      {/* One filter row; it scopes every insight below. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Segmented<Period>
          label="Period"
          layoutId="dashboard-period"
          size="sm"
          options={PERIOD_OPTIONS}
          value={days}
          onChange={setDays}
        />
        <p className="text-xs text-fog" aria-live="polite">
          {refreshing && insights ? "Updating…" : `Showing jobs found in the last ${days} days`}
        </p>
      </div>

      <div className={cn("mt-4 space-y-4 transition-opacity duration-200", refreshing && insights && "opacity-60")}>
        {/* Row 1: headline numbers (one compact strip on phones) */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <CardSkeleton key={key} className={key > 0 ? "hidden md:block" : undefined} />
            ))}
          </div>
        ) : insightsStatus === "error" ? (
          <WidgetEmpty>Insights couldn&apos;t load right now. Top matches below still work; try again in a moment.</WidgetEmpty>
        ) : (
          <>
            <KpiStrip insights={insights} className="md:hidden" />
            <div className="hidden gap-4 md:grid md:grid-cols-3">
              <NewJobsCard insights={insights} />
              <ApplyReadyCard insights={insights} />
              <MatchQualityCard insights={insights} />
            </div>
          </>
        )}

        {/* Row 2: matches | chart + tiles */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {status === "loading" ? (
            <CardSkeleton className="min-h-[420px]" />
          ) : (
            <TopMatchesList jobs={topJobs} rankedJobs={rankedJobs} failed={rankingsFailed} />
          )}
          <div className="min-w-0 space-y-4">
            {loading ? (
              <>
                <CardSkeleton className="h-[290px]" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[0, 1, 2].map((key) => (
                    <CardSkeleton key={key} />
                  ))}
                </div>
              </>
            ) : insights ? (
              <>
                <JobsFoundChart insights={insights} />
                <HighlightTiles insights={insights} bestMatch={topJobs[0] ?? null} applications={stats.applications} />
              </>
            ) : null}
          </div>
        </div>

        {/* Row 3: news · locations · skills */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-3">
            <NewsSummary className="h-full" />
          </div>
          {loading ? (
            <>
              <CardSkeleton className="xl:col-span-4" />
              <CardSkeleton className="lg:col-span-2 xl:col-span-5" />
            </>
          ) : insights ? (
            <>
              <div className="min-w-0 xl:col-span-4">
                <LocationBars insights={insights} className="h-full" />
              </div>
              <div className="min-w-0 lg:col-span-2 xl:col-span-5">
                <SkillsToLearn insights={insights} className="h-full" />
              </div>
            </>
          ) : null}
        </div>

        {/* Row 4: the scheduled runs (from the worker's local history, works without the database) */}
        <RecentRuns />
      </div>
    </AppShell>
  );
}
