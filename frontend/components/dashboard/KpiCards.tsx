"use client";

// The three headline cards across the top of the dashboard: new jobs (with
// the change vs the previous period), jobs the AI recommends applying to,
// and the average match score as a half-circle meter.
import { Widget, WidgetLink } from "@/components/dashboard/Widget";
import { HalfMeter } from "@/components/ui/HalfMeter";
import { TrendDownIcon, TrendUpIcon } from "@/components/ui/icons";
import { CountUp } from "@/components/ui/motion";
import { countOf, periodDelta } from "@/lib/insights";
import { cn } from "@/lib/utils";
import type { InsightsResponse } from "@/types/insights";

function BigNumber({ value }: { value: number }) {
  return (
    <p className="text-[40px] font-semibold leading-none tracking-tight text-zinc-50">
      <CountUp value={value} className="normal-nums" />
    </p>
  );
}

export function NewJobsCard({ insights }: { insights: InsightsResponse }) {
  const { jobs_in_period: current, jobs_previous_period: previous, days, total_jobs } = insights;
  const delta = periodDelta(current, previous);
  const sign = delta.change > 0 ? "+" : "";
  return (
    <Widget
      id="kpi-new-jobs"
      title="New jobs"
      sub={`Found in the last ${days} days`}
      footer={<WidgetLink href="/jobs">All jobs</WidgetLink>}
    >
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <BigNumber value={current} />
        <span
          className={cn(
            "mb-0.5 inline-flex items-center gap-1 text-sm font-semibold",
            delta.direction === "up" ? "text-positive" : delta.direction === "down" ? "text-danger" : "text-fog",
          )}
        >
          {delta.direction === "up" ? <TrendUpIcon size={15} /> : delta.direction === "down" ? <TrendDownIcon size={15} /> : null}
          {delta.direction === "flat" ? "No change" : `${sign}${delta.change.toLocaleString("en-IN")}`}
        </span>
      </div>
      <p className="mt-2 text-sm text-fog">
        vs {previous.toLocaleString("en-IN")} in the {days} days before · {total_jobs.toLocaleString("en-IN")} tracked in total
      </p>
    </Widget>
  );
}

const MIX = [
  { name: "APPLY", label: "Apply", dot: "bg-positive" },
  { name: "CONSIDER", label: "Consider", dot: "bg-info" },
  { name: "REVIEW", label: "Review", dot: "bg-caution" },
  { name: "AVOID", label: "Avoid", dot: "bg-danger" },
] as const;

export function ApplyReadyCard({ insights }: { insights: InsightsResponse }) {
  const apply = countOf(insights.recommendations, "APPLY");
  return (
    <Widget
      id="kpi-apply-ready"
      title="Recommended to apply"
      sub={`Of ${insights.analyzed_jobs} jobs the AI analysed`}
      footer={<WidgetLink href="/jobs?rec=APPLY">See these jobs</WidgetLink>}
    >
      <BigNumber value={apply} />
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fog" aria-label="All recommendations">
        {MIX.map((entry) => (
          <li key={entry.name} className="inline-flex items-center gap-1.5">
            <span className={cn("h-1.5 w-1.5 rounded-full", entry.dot)} aria-hidden="true" />
            <span className="font-semibold text-zinc-200">{countOf(insights.recommendations, entry.name)}</span>
            {entry.label}
          </li>
        ))}
      </ul>
    </Widget>
  );
}

/** Half-circle meter: honey fill on a lighter track of the same hue. */
export function MatchQualityCard({ insights }: { insights: InsightsResponse }) {
  const average = insights.average_match;
  return (
    <Widget
      id="kpi-match-quality"
      title="Match quality"
      sub="Average match score of analysed jobs"
      footer={<WidgetLink href="/jobs?sort=match">Best matches first</WidgetLink>}
      bodyClassName="flex flex-col items-center justify-end"
    >
      {average === null ? (
        <p className="py-6 text-sm text-fog">No jobs analysed in this period yet.</p>
      ) : (
        <div
          className="relative flex w-full flex-col items-center"
          role="img"
          aria-label={`Average match ${average} out of 100 across ${insights.analyzed_jobs} analysed jobs`}
        >
          <HalfMeter value={average} />
          <p className="absolute bottom-0 text-[32px] font-semibold leading-none tracking-tight text-zinc-50">
            {average}
            <span className="text-lg text-fog">%</span>
          </p>
        </div>
      )}
    </Widget>
  );
}
