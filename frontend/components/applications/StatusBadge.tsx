// Application status badge: a neutral chip with a small coloured dot. The
// text label is always present (never colour-only); unknown backend values
// get a grey dot instead of crashing.
import { cn } from "@/lib/utils";
import { statusLabel } from "@/lib/applicationStatus";

export const STATUS_DOTS: Record<string, string> = {
  saved: "bg-fog-dim",
  applied: "bg-info",
  assessment: "bg-caution",
  interview: "bg-chart",
  offer: "bg-positive",
  rejected: "bg-danger",
  withdrawn: "bg-fog-faint",
};

export function StatusDot({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOTS[status] ?? "bg-fog-dim", className)} aria-hidden="true" />
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-line bg-ink-850 px-2 py-0.5 text-xs font-medium text-zinc-200",
        className,
      )}
    >
      <StatusDot status={status} />
      {statusLabel(status)}
    </span>
  );
}
