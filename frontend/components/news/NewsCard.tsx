"use client";

// Hiring-news display pieces: type badge, full timeline card (News page) and
// compact row (dashboard widget). Titles open the original article in a new tab.
import {
  BriefcaseIcon,
  CalendarIcon,
  GlobeIcon,
  GraduationIcon,
  NewsIcon,
  PinIcon,
  ShieldIcon,
  TrophyIcon,
  UserIcon,
} from "@/components/ui/icons";
import { CompanyAvatar } from "@/components/ui/motion";
import { cleanDomain, displayTitle, meaningful, newsTypeLabel, storyTime, timeAgo } from "@/lib/news";
import { cn } from "@/lib/utils";
import type { NewsItem } from "@/types/news";

const TYPE_ICON: Record<string, typeof NewsIcon> = {
  internship: GraduationIcon,
  fresher_hiring: BriefcaseIcon,
  hiring_challenge: TrophyIcon,
  other: NewsIcon,
};

export function NewsTypeBadge({ type, className }: { type: string | null; className?: string }) {
  const Icon = TYPE_ICON[type ?? "other"] ?? NewsIcon;
  return (
    <span className={cn("chip text-zinc-300", className)}>
      <Icon size={12} className="text-fog-dim" />
      {newsTypeLabel(type)}
    </span>
  );
}

export function NewBadge() {
  return (
    <span className="inline-flex items-center rounded-md bg-accent/10 px-1.5 py-0.5 text-[11px] font-medium text-accent-soft">
      New
    </span>
  );
}

function Meta({ icon, children, className }: { icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className="shrink-0 text-fog-dim">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  );
}

export function NewsCard({ item, isNew }: { item: NewsItem; isNew: boolean }) {
  const text = (item.summary ?? item.snippet ?? "").trim();
  const when = timeAgo(storyTime(item));
  const domain = cleanDomain(item.source_domain);
  const roles = (item.roles ?? []).map((role) => meaningful(role)).filter((role): role is string => role !== null).slice(0, 5);
  const deadline = meaningful(item.deadline);
  const eligibility = meaningful(item.eligibility);
  const location = meaningful(item.location_scope);

  return (
    <article className="card card-hover group relative h-full p-5">
      <div className="flex gap-3.5">
        <CompanyAvatar name={item.company ?? domain} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.company ? <span className="mr-1 text-sm font-medium text-zinc-200">{item.company}</span> : null}
            <NewsTypeBadge type={item.opportunity_type} />
            {isNew ? <NewBadge /> : null}
            {when ? <span className="ml-auto text-xs text-fog-dim">{when}</span> : null}
          </div>

          <h3 className="mt-2 text-[15px] font-semibold leading-snug tracking-tight">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              title={item.title}
              className="rounded after:absolute after:inset-0 after:content-[''] group-hover:text-accent-soft"
            >
              {displayTitle(item)}
            </a>
          </h3>

          {text ? <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-fog">{text}</p> : null}

          {roles.length > 0 ? (
            <ul aria-label="Roles" className="mt-3 flex flex-wrap gap-1.5">
              {roles.map((role) => (
                <li key={role} className="chip max-w-full break-words">
                  {role}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fog">
            {deadline ? (
              <Meta icon={<CalendarIcon size={13} />} className="font-medium text-zinc-200">
                Apply by {deadline}
              </Meta>
            ) : null}
            {eligibility ? <Meta icon={<UserIcon size={13} />}>{eligibility}</Meta> : null}
            {location ? <Meta icon={<PinIcon size={13} />}>{location}</Meta> : null}
            {domain ? <Meta icon={<GlobeIcon size={13} />}>{domain}</Meta> : null}
            {item.ai_checked ? <Meta icon={<ShieldIcon size={13} />}>AI-checked</Meta> : null}
          </div>
        </div>
      </div>
    </article>
  );
}

/** Compact row for the dashboard widget. */
export function NewsRow({ item, isNew }: { item: NewsItem; isNew: boolean }) {
  const when = timeAgo(storyTime(item));
  return (
    <div className="group relative px-4 py-3 transition-colors hover:bg-ink-850/60">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        title={item.title}
        className="line-clamp-2 text-sm font-medium leading-snug text-zinc-100 after:absolute after:inset-0 after:content-[''] group-hover:text-accent-soft"
      >
        {displayTitle(item)}
      </a>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fog-dim">
        {item.company ? <span className="font-medium text-fog">{item.company}</span> : null}
        <span>{newsTypeLabel(item.opportunity_type)}</span>
        {when ? <span>· {when}</span> : null}
        {isNew ? <span className="font-medium text-accent-soft">· New</span> : null}
      </div>
    </div>
  );
}
