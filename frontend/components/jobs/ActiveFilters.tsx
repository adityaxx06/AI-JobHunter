"use client";

// Active-filter chips + Clear all. Each chip removes exactly one filter;
// Clear all resets search, filters, sort, and page to defaults.
import { CloseIcon } from "@/components/ui/icons";

export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilters({
  filters,
  onClearAll,
}: {
  filters: ActiveFilter[];
  onClearAll: () => void;
}) {
  if (filters.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Active filters">
      {filters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          onClick={filter.onRemove}
          aria-label={`Remove ${filter.label} filter`}
          title={`Remove ${filter.label}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/[0.08] py-1 pl-2.5 pr-2 text-xs font-medium text-zinc-100 transition-colors hover:border-accent hover:bg-accent/[0.14]"
        >
          {filter.label}
          <CloseIcon size={12} className="text-fog" />
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="rounded-full px-2 py-1 text-xs font-semibold text-accent-soft transition-colors hover:underline"
      >
        Clear all
      </button>
    </div>
  );
}
