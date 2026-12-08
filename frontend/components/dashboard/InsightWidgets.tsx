"use client";

// Smaller dashboard widgets: highlight tiles, hiring-news summary, top
// locations (ranked bars) and skills to learn (chips). Every number comes
// from the API; empty data shows a short message, never a placeholder value.
import Link from "next/link";
import { Widget, WidgetEmpty, WidgetLink } from "@/components/dashboard/Widget";
import { useNews } from "@/components/providers/NewsProvider";
import { ApplicationsIcon, BuildingIcon, PlusIcon, TargetIcon } from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import { Skeleton } from "@/components/ui/Skeleton";
import { locationHref, locationLabel } from "@/lib/insights";
import { displayTitle, storyTime, timeAgo } from "@/lib/news";
import { cn } from "@/lib/utils";
import type { InsightsResponse } from "@/types/insights";
import type { RankedJob } from "@/types/job";

// --- Highlight tiles -------------------------------------------------------------

function Tile({
  label,
  icon,
  value,
  detail,
  href,
  className,
}: {
  label: string;
  icon: React.ReactNode;
  value: React.ReactNode;
  detail: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs font-medium text-fog">
        <span className="text-fog-dim">{icon}</span>
        {label}
      </p>
      <p className="mt-3 truncate text-lg font-semibold leading-tight tracking-tight text-zinc-50">{value}</p>
      <p className="mt-1 truncate text-xs text-fog">{detail}</p>
    </>
  );
  return href ? (
    <Link href={href} className={cn("card card-hover block min-w-0 p-4", className)}>
      {body}
    </Link>
  ) : (
    <div className={cn("card min-w-0 p-4", className)}>{body}</div>
  );
}

export function HighlightTiles({
  insights,
  bestMatch,
  applications,
}: {
  insights: InsightsResponse;
  bestMatch: RankedJob | null;
  /** Tracked applications (all time); null when the count couldn't load. */
  applications: number | null;
}) {
  const company = insights.top_companies[0] ?? null;

  // Phones: the company (long names) gets a full row, the other two share one.
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <Tile
        className="col-span-2 sm:col-span-1"
        label="Top hiring company"
        icon={<BuildingIcon size={13} />}
        value={company ? company.name : "—"}
        detail={company ? `${company.count} ${company.count === 1 ? "opening" : "openings"} in ${insights.days} days` : "No openings in this period"}
        href={company ? `/jobs?q=${encodeURIComponent(company.name)}` : undefined}
      />
      <Tile
        label="Best match"
        icon={<TargetIcon size={13} />}
        value={bestMatch ? `${bestMatch.match_score}% match` : "—"}
        detail={bestMatch ? (bestMatch.title ?? "Untitled role") : "No ranked jobs yet"}
        href={bestMatch ? `/jobs/${bestMatch.job_id}` : undefined}
      />
      <Tile
        label="Applications"
        icon={<ApplicationsIcon size={13} />}
        value={applications === null ? "—" : `${applications} tracked`}
        detail={applications ? "Open your application board" : "Track a job from its page"}
        href="/applications"
      />
    </div>
  );
}

// --- Hiring news ---------------------------------------------------------------------

export function NewsSummary({ className }: { className?: string }) {
  const { latest, status, unreadCount, reload } = useNews();
  const companies: string[] = [];
  for (const item of latest) {
    const name = item.company?.trim();
    if (name && !companies.includes(name)) companies.push(name);
    if (companies.length === 5) break;
  }
  const newest = latest[0] ?? null;
  const newestTime = newest ? timeAgo(storyTime(newest)) : null;

  return (
    <Widget
      id="news-summary"
      className={className}
      title="Hiring news"
      sub={
        status !== "ready" ? "Drives, fresher hiring and challenges"
        : unreadCount > 0 ? `${unreadCount} new ${unreadCount === 1 ? "story" : "stories"} since your last visit`
        : "You're all caught up"
      }
      footer={<WidgetLink href="/news">Read hiring news</WidgetLink>}
    >
      {status === "loading" ? (
        <div className="space-y-3" aria-label="Loading news">
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-9 w-9 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : status === "error" ? (
        <WidgetEmpty>
          News couldn&apos;t load.{" "}
          <button type="button" onClick={reload} className="font-semibold text-zinc-100 hover:underline">
            Try again
          </button>
        </WidgetEmpty>
      ) : latest.length === 0 ? (
        <WidgetEmpty>No hiring news in the last 30 days yet. It&apos;s collected with every email digest.</WidgetEmpty>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2" aria-label="Companies in the latest news">
            {companies.map((name) => (
              <li key={name} title={name}>
                <CompanyAvatar name={name} size={36} className="rounded-full" />
                <span className="sr-only">{name}</span>
              </li>
            ))}
          </ul>
          {newest ? (
            <a
              href={newest.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 block rounded-xl bg-ink-850 px-3 py-2.5 transition-colors hover:bg-ink-800"
            >
              <span className="block text-[11px] font-medium text-fog-dim">
                Latest{newestTime ? ` · ${newestTime}` : ""}
              </span>
              <span className="mt-0.5 line-clamp-2 text-sm font-medium text-zinc-100">{displayTitle(newest)}</span>
            </a>
          ) : null}
        </>
      )}
    </Widget>
  );
}

// --- Top locations ---------------------------------------------------------------------

export function LocationBars({ insights, className }: { insights: InsightsResponse; className?: string }) {
  const rows = insights.top_locations;
  const max = rows.reduce((best, row) => Math.max(best, row.count), 0);
  return (
    <Widget id="top-locations" className={className} title="Where the jobs are" sub={`Jobs found in the last ${insights.days} days, by location`}>
      {rows.length === 0 ? (
        <WidgetEmpty>No locations to show for this period yet.</WidgetEmpty>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => {
            const share = max > 0 ? row.count / max : 0;
            return (
              <li key={row.name}>
                <Link
                  href={locationHref(row.name)}
                  className="group grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 rounded-lg outline-none"
                  aria-label={`${locationLabel(row.name)}: ${row.count} ${row.count === 1 ? "job" : "jobs"}`}
                >
                  <span className="truncate text-sm text-zinc-200 group-hover:text-zinc-50">{locationLabel(row.name)}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-[18px] rounded-r-[4px] bg-chart transition-opacity group-hover:opacity-80"
                      style={{ width: `max(4px, calc((100% - 2.5rem) * ${share}))` }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold tabular-nums text-zinc-200">{row.count}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}

// --- Skills to learn ---------------------------------------------------------------------

export function SkillsToLearn({ insights, className }: { insights: InsightsResponse; className?: string }) {
  const skills = insights.missing_skills;
  return (
    <Widget
      id="skills-to-learn"
      className={className}
      title="Skills to learn"
      sub="What your matches most often say you're missing"
    >
      {skills.length === 0 ? (
        <WidgetEmpty>No skill gaps found in this period. Nice.</WidgetEmpty>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill.name}>
              <Link
                href={`/jobs?q=${encodeURIComponent(skill.name)}`}
                title={`See jobs that mention ${skill.name}`}
                className="inline-flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/[0.07] py-1.5 pl-1.5 pr-3 text-sm font-medium text-zinc-100 transition-colors hover:border-accent hover:bg-accent/[0.14]"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-md border border-accent/50 text-accent-soft" aria-hidden="true">
                  <PlusIcon size={12} />
                </span>
                {skill.name}
                <span className="text-xs font-semibold tabular-nums text-fog">
                  {skill.count}
                  <span className="sr-only"> {skill.count === 1 ? "job" : "jobs"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
