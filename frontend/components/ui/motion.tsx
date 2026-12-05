"use client";

// Small animation building blocks used across pages.
import { animate, motion, type Variants } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Parent that reveals its <StaggerItem> children one after another. */
export const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035 } },
};

export const staggerChild: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } },
};

export function Stagger({
  children,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "ul" | "section";
}) {
  const Component = motion[as];
  return (
    <Component variants={staggerParent} initial="hidden" animate="show" className={className}>
      {children}
    </Component>
  );
}

export function StaggerItem({
  children,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "li";
}) {
  const Component = motion[as];
  return (
    <Component variants={staggerChild} className={className}>
      {children}
    </Component>
  );
}

/**
 * Number that counts up to `value` (and glides to a new value when it
 * changes). Screen readers get only the final number; reduced-motion users
 * see it immediately.
 */
export function CountUp({ value, duration = 0.7, className }: { value: number; duration?: number; className?: string }) {
  const [display, setDisplay] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      current.current = value;
      setDisplay(value);
      return;
    }
    const controls = animate(current.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        current.current = latest;
        setDisplay(latest);
      },
    });
    // Always land on the real number, even if animation frames are paused
    // (background tab, throttled or headless browser).
    const settle = window.setTimeout(() => {
      current.current = value;
      setDisplay(value);
    }, duration * 1000 + 150);
    return () => {
      controls.stop();
      window.clearTimeout(settle);
    };
  }, [value, duration]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span aria-hidden="true">{Math.round(display).toLocaleString("en-IN")}</span>
      <span className="sr-only">{value.toLocaleString("en-IN")}</span>
    </span>
  );
}

/** Circular score gauge that draws itself in. `null` shows an empty ring. */
export function ScoreRing({
  value,
  size = 56,
  stroke = 4,
  label,
  className,
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  label?: string;
  className?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const color = value === null ? "rgb(var(--fog-faint))" : "rgb(var(--chart))";
  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={value === null ? `${label ?? "Score"} not available` : `${label ?? "Score"} ${pct} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          stroke={value === null ? "rgb(var(--ink-800))" : "rgb(var(--chart-track))"}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - pct / 100) }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-semibold tabular-nums" style={{ fontSize: size * 0.28 }}>
          {value === null ? "—" : pct}
        </span>
        {/* The caption only fits inside larger rings; smaller ones rely on the aria-label. */}
        {label && size >= 56 ? (
          <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-fog-dim">{label}</span>
        ) : null}
      </span>
    </div>
  );
}

/** Company initials on a neutral tile. */
export function CompanyAvatar({ name, size = 40, className }: { name: string | null; size?: number; className?: string }) {
  const clean = (name ?? "").replace(/[^A-Za-z0-9 &]/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const initials = (words.length >= 2 ? words[0][0] + words[1][0] : clean.slice(0, 2)).toUpperCase() || "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg border border-line bg-ink-850 font-semibold text-zinc-300",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
    >
      {initials}
    </span>
  );
}
