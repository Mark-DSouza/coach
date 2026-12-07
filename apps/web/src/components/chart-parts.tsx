// Shared Recharts styling (dataviz marks & anatomy): recessive hairline grid and axes, 2px lines,
// 4px rounded bar ends capped at 24px, and a tooltip where the value leads. Colours are the
// CSS variables in index.css, so dark mode picks its own validated steps.
import type { TooltipContentProps } from "recharts";
import { formatShortDate } from "@/lib/format";

export const SERIES_1 = "var(--series-1)";
export const SERIES_2 = "var(--series-2)";

export const gridProps = {
  stroke: "var(--chart-grid)",
  vertical: false,
} as const;

const tick = { fill: "var(--chart-ink)", fontSize: 12 };

/** A date x-axis: `dataKey` holds `YYYY-MM-DD`. */
export const dateAxisProps = {
  tick,
  tickFormatter: (date: string) => formatShortDate(date),
  tickLine: false,
  axisLine: { stroke: "var(--chart-axis)" },
  minTickGap: 16,
} as const;

export const valueAxisProps = {
  tick,
  tickLine: false,
  axisLine: false,
  width: 44,
} as const;

export const barProps = {
  radius: [4, 4, 0, 0] as [number, number, number, number],
  maxBarSize: 24,
  isAnimationActive: false,
} as const;

export const lineProps = {
  type: "monotone",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  dot: { r: 4, strokeWidth: 2, stroke: "var(--card)" },
  activeDot: { r: 5, strokeWidth: 2, stroke: "var(--card)" },
  isAnimationActive: false,
} as const;

/**
 * Tooltip content: the value first, strong, then the date. `format` turns the plotted number
 * back into display text (units already applied).
 */
export function valueTooltip(format: (value: number) => string) {
  return function ValueTooltip({
    active,
    payload,
    label,
  }: TooltipContentProps) {
    const value = payload[0]?.value;
    if (!active || typeof value !== "number") return null;
    return (
      <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-sm">
        <div className="font-semibold text-popover-foreground">
          {format(value)}
        </div>
        <div className="text-muted-foreground">
          {typeof label === "string" ? formatShortDate(label) : label}
        </div>
      </div>
    );
  };
}
