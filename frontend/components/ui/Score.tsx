// Score + recommendation visuals. Neutral chips; colour appears only as a small
// status dot, and a text label always accompanies it (readable without colour).
import { cn } from "@/lib/utils";
import type { Recommendation } from "@/types/job";

export function MatchScore({ value }: { value: number }) {
  return (
    <span
      className="inline-flex items-baseline gap-1 rounded-md border border-line bg-ink-850 px-2 py-0.5 text-sm font-semibold text-zinc-100"
      aria-label={`Match score ${value} percent`}
    >
      <span className="tabular-nums">{value}%</span>
      <span className="text-[11px] font-medium text-fog">match</span>
    </span>
  );
}

export function TrustScore({ value }: { value: number }) {
  const dot = value >= 70 ? "bg-positive" : value >= 50 ? "bg-caution" : "bg-danger";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-fog"
      aria-label={`Trust score ${value} out of 100`}
      title="How trustworthy the listing looks (source, details, company)"
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden="true" />
      Trust <span className="font-semibold tabular-nums text-zinc-200">{value}</span>
    </span>
  );
}

const RECOMMENDATION_STYLES: Record<Recommendation, { label: string; dot: string }> = {
  APPLY: { label: "Apply", dot: "bg-positive" },
  CONSIDER: { label: "Consider", dot: "bg-info" },
  REVIEW: { label: "Review", dot: "bg-caution" },
  AVOID: { label: "Avoid", dot: "bg-danger" },
};

export function RecommendationBadge({ value }: { value: Recommendation | string }) {
  const style = RECOMMENDATION_STYLES[value as Recommendation] ?? { label: String(value), dot: "bg-fog-dim" };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-ink-850 px-2 py-0.5 text-xs font-medium text-zinc-200">
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {style.label}
    </span>
  );
}
