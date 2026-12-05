"use client";

// Segmented control: a raised pill slides to the selected option.
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  count?: number;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  layoutId,
  label,
  className,
  size = "md",
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Unique per control on the page (drives the sliding pill). */
  layoutId: string;
  label: string;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-ink-850 p-0.5 [scrollbar-width:none]",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative shrink-0 rounded-md font-medium transition-colors",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              active ? "text-zinc-50" : "text-fog hover:text-zinc-100",
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-md border border-line bg-ink-900 shadow-card"
                transition={{ type: "spring", stiffness: 600, damping: 45 }}
              />
            ) : null}
            <span className="relative flex items-center gap-1.5">
              {option.label}
              {option.count !== undefined ? (
                <span
                  className={cn(
                    "rounded-md px-1.5 text-[11px] tabular-nums",
                    active ? "text-fog" : "text-fog-dim",
                  )}
                >
                  {option.count}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
