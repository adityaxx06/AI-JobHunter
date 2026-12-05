"use client";

// Half-circle meter (0-100): an amber arc on a lighter track of the same hue
// that draws itself in. Decorative; the caller supplies the readable number
// and the accessible label.
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function HalfMeter({ value, className }: { value: number; className?: string }) {
  const width = 200;
  const stroke = 16;
  const radius = (width - stroke) / 2;
  const cx = width / 2;
  const cy = radius + stroke / 2;
  const arc = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  const pct = Math.max(0, Math.min(100, value)) / 100;
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${cy + stroke / 2}`} className={cn("max-w-[220px]", className)} aria-hidden="true">
      <path d={arc} fill="none" stroke="rgb(var(--chart-track))" strokeWidth={stroke} strokeLinecap="round" />
      {pct > 0 ? (
        <motion.path
          d={arc}
          fill="none"
          stroke="rgb(var(--chart))"
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: pct }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
    </svg>
  );
}
