// A drawn preview of the dashboard for the landing page. Every company and
// number here is made up and labelled "Sample data": the landing page never
// shows real jobs, profiles or counts.
import { ClockIcon, PinIcon, ShieldIcon, SparkIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const KPIS = [
  { label: "New jobs today", value: "18" },
  { label: "Strong matches", value: "6" },
  { label: "Applied", value: "4" },
  { label: "Interviews", value: "1" },
];

const MATCHES = [
  { title: "Machine Learning Intern", company: "Example Labs", place: "Remote", match: 92, trust: "Verified source" },
  { title: "Full-Stack Developer (Fresher)", company: "Sample Systems", place: "Bengaluru", match: 87, trust: "Verified source" },
  { title: "Data Analyst Intern", company: "Demo Analytics", place: "Pune · Hybrid", match: 81, trust: "Check details" },
];

const NAV = ["Dashboard", "Jobs", "News", "Saved", "Applications", "Profile"];

export function DashboardPreview() {
  return (
    <div className="card relative overflow-hidden p-2 shadow-pop sm:p-3" aria-label="Sample dashboard preview" role="img">
      <div className="flex gap-3" aria-hidden="true">
        {/* Sidebar */}
        <div className="hidden w-44 shrink-0 flex-col rounded-xl border border-line bg-ink-900 p-3 md:flex">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-ink">
              <SparkIcon size={13} />
            </span>
            <span className="text-xs font-semibold text-zinc-50">AI-JobHunter</span>
          </div>
          <div className="mt-4 space-y-1">
            {NAV.map((item, index) => (
              <div
                key={item}
                className={cn(
                  "rounded-lg px-2 py-1.5 text-[11px]",
                  index === 0 ? "bg-accent/[0.16] font-semibold text-zinc-50" : "text-fog",
                )}
              >
                {item}
              </div>
            ))}
          </div>
          <div className="mt-auto rounded-lg bg-ink-850 p-2">
            <p className="flex items-center gap-1 text-[10px] text-fog-dim">
              <ClockIcon size={10} /> Next email digest
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-zinc-100">Today, 6:00 PM</p>
          </div>
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1 rounded-xl bg-ink-950 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-zinc-50 sm:text-base">Good morning</p>
              <p className="text-[11px] text-fog">Here's how your job search is going</p>
            </div>
            <span className="chip text-[10px]">Sample data</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {KPIS.map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-line bg-ink-900 p-2.5">
                <p className="text-[10px] text-fog">{kpi.label}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-50">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-2 rounded-xl border border-line bg-ink-900 p-3">
            <p className="text-xs font-semibold text-zinc-50">Top matches</p>
            <ul className="mt-2 divide-y divide-line-soft">
              {MATCHES.map((job) => (
                <li key={job.title} className="flex items-center gap-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-850 text-[11px] font-semibold text-zinc-200">
                    {job.company.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-100">{job.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-fog">
                      {job.company} · <PinIcon size={9} /> {job.place}
                    </p>
                  </div>
                  <span className="hidden items-center gap-1 text-[10px] text-fog sm:flex">
                    <ShieldIcon size={11} /> {job.trust}
                  </span>
                  <div className="w-16 shrink-0 text-right">
                    <p className="text-xs font-semibold tabular-nums text-zinc-50">{job.match}%</p>
                    <div className="mt-1 h-1 rounded-full bg-chart-track">
                      <div className="h-1 rounded-full bg-chart" style={{ width: `${job.match}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
