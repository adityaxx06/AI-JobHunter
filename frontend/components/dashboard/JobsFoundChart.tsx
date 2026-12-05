"use client";

// New jobs per day as thin columns (one series, so no legend: the title
// names it). Hairline grid, clean y ticks, the peak labelled on its cap.
// Hover or arrow keys move a highlight across the days with a tooltip; a
// hidden table carries every value for screen readers.
import { motion } from "framer-motion";
import { useState } from "react";
import { Widget } from "@/components/dashboard/Widget";
import { useElementWidth } from "@/hooks/useElementWidth";
import { formatDay, niceTicks, xLabelIndexes } from "@/lib/insights";
import type { InsightsResponse } from "@/types/insights";

const PLOT_HEIGHT = 170;
const AXIS_BAND = 24; // room for the date labels under the plot
const TOP_PAD = 18; // room for the peak label above the tallest column
const LEFT = 30; // y tick labels
const RIGHT = 4;

/** Column with a rounded top (data end) and a square base. */
function columnPath(x: number, y: number, width: number, baseline: number): string {
  const height = baseline - y;
  const radius = Math.min(4, width / 2, height);
  return [
    `M ${x} ${baseline}`,
    `V ${y + radius}`,
    `Q ${x} ${y} ${x + radius} ${y}`,
    `H ${x + width - radius}`,
    `Q ${x + width} ${y} ${x + width} ${y + radius}`,
    `V ${baseline}`,
    "Z",
  ].join(" ");
}

export function JobsFoundChart({ insights }: { insights: InsightsResponse }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const data = insights.jobs_per_day;
  const count = data.length;
  const max = data.reduce((best, day) => Math.max(best, day.count), 0);
  const total = data.reduce((sum, day) => sum + day.count, 0);
  const peakIndex = max > 0 ? data.map((day) => day.count).lastIndexOf(max) : -1;
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];

  const plotWidth = Math.max(0, width - LEFT - RIGHT);
  const band = count > 0 ? plotWidth / count : 0;
  const barWidth = Math.max(2, Math.min(24, band * 0.62, band - 2));
  const baseline = TOP_PAD + PLOT_HEIGHT;
  const y = (value: number) => TOP_PAD + PLOT_HEIGHT - (value / top) * PLOT_HEIGHT;
  const center = (index: number) => LEFT + band * index + band / 2;
  const labels = xLabelIndexes(count, Math.max(2, Math.floor(plotWidth / 64)));

  const activeDay = active !== null ? data[active] : null;
  const summary =
    max > 0
      ? `New jobs per day over the last ${insights.days} days: ${total} in total, the most on ${formatDay(data[peakIndex].date)} (${max}).`
      : `No new jobs in the last ${insights.days} days.`;

  function pointAt(clientX: number, element: Element) {
    const box = element.getBoundingClientRect();
    const index = Math.floor((clientX - box.left - LEFT) / band);
    setActive(index >= 0 && index < count ? index : null);
  }

  function onKey(event: React.KeyboardEvent) {
    if (count === 0) return;
    const current = active ?? count - 1;
    const next =
      event.key === "ArrowLeft" ? Math.max(0, current - 1)
      : event.key === "ArrowRight" ? Math.min(count - 1, current + 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? count - 1
      : null;
    if (next !== null) {
      event.preventDefault();
      setActive(next);
    }
  }

  return (
    <Widget
      id="jobs-found"
      title="Jobs found"
      sub={`New jobs per day · last ${insights.days} days`}
      action={
        <p className="text-right text-xs text-fog">
          <span className="block text-lg font-semibold leading-tight text-zinc-50">{total.toLocaleString("en-IN")}</span>
          in total
        </p>
      }
    >
      <div
        ref={ref}
        role="img"
        aria-label={`${summary} Use the arrow keys to read each day.`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setActive((value) => value ?? (count > 0 ? count - 1 : null))}
        onBlur={() => setActive(null)}
        className="relative rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ height: TOP_PAD + PLOT_HEIGHT + AXIS_BAND }}
      >
        {width > 0 && count > 0 ? (
          <svg width={width} height={TOP_PAD + PLOT_HEIGHT + AXIS_BAND} className="block overflow-visible">
            {/* Grid + y ticks */}
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke="rgb(var(--line))" strokeWidth={1} shapeRendering="crispEdges" />
                <text x={LEFT - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-fog-dim text-[10px] tabular-nums">
                  {tick.toLocaleString("en-IN")}
                </text>
              </g>
            ))}

            {/* Hover column wash */}
            {active !== null ? (
              <rect x={LEFT + band * active} y={TOP_PAD} width={band} height={PLOT_HEIGHT} rx={4} fill="rgb(var(--ink-800))" opacity={0.7} />
            ) : null}

            {/* Columns (regrow when the period changes) */}
            <g key={insights.days}>
              {data.map((day, index) =>
                day.count > 0 ? (
                  <motion.path
                    key={day.date}
                    d={columnPath(center(index) - barWidth / 2, y(day.count), barWidth, baseline)}
                    fill="rgb(var(--chart))"
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.5, delay: Math.min(index * 0.01, 0.3), ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformBox: "fill-box", transformOrigin: "bottom" }}
                  />
                ) : null,
              )}
            </g>

            {/* Peak value on its cap */}
            {peakIndex >= 0 ? (
              <text
                x={center(peakIndex)}
                y={y(max) - 6}
                textAnchor="middle"
                className="fill-zinc-200 text-[11px] font-semibold tabular-nums"
              >
                {max.toLocaleString("en-IN")}
              </text>
            ) : null}

            {/* Date labels */}
            {labels.map((index) => (
              <text
                key={index}
                x={Math.min(Math.max(center(index), LEFT + 14), width - RIGHT - 14)}
                y={baseline + 16}
                textAnchor="middle"
                className="fill-fog-dim text-[10px]"
              >
                {formatDay(data[index].date)}
              </text>
            ))}

            {/* Pointer layer: snaps to the nearest day */}
            <rect
              x={LEFT}
              y={0}
              width={plotWidth}
              height={TOP_PAD + PLOT_HEIGHT}
              fill="transparent"
              onPointerMove={(event) => pointAt(event.clientX, event.currentTarget.ownerSVGElement ?? event.currentTarget)}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        ) : null}

        {max === 0 && width > 0 ? (
          <p className="absolute inset-x-0 top-1/3 text-center text-sm text-fog">No new jobs in this period yet.</p>
        ) : null}

        {/* Tooltip */}
        {activeDay && active !== null ? (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 shadow-pop"
            style={{ left: Math.min(Math.max(center(active), 60), Math.max(60, width - 60)) }}
          >
            <p className="text-sm font-semibold tabular-nums text-zinc-50">
              {activeDay.count.toLocaleString("en-IN")} {activeDay.count === 1 ? "new job" : "new jobs"}
            </p>
            <p className="text-[11px] text-fog">{formatDay(activeDay.date, true)}</p>
          </div>
        ) : null}
      </div>

      {/* Same numbers without the picture */}
      <table className="sr-only">
        <caption>New jobs per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">New jobs</th>
          </tr>
        </thead>
        <tbody>
          {data.map((day) => (
            <tr key={day.date}>
              <td>{formatDay(day.date, true)}</td>
              <td>{day.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Widget>
  );
}
