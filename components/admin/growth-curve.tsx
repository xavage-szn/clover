"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type CurvePoint = { label: string; value: number };
export type CurveSeries = {
  id: string;
  label: string;
  caption: string;
  points: CurvePoint[];
  color: string;
  /** Formats values as money when true. */
  money?: boolean;
};

const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });
const fmt = (value: number, money?: boolean) => (money ? `₦${compact.format(value)}` : compact.format(value));

/** A smooth curve through the points that never overshoots them (monotone cubic interpolation). */
function curvePath(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n === 0) return "";
  if (n === 1) return `M0,${ys[0]} L100,${ys[0]}`;
  const dx = xs.slice(1).map((x, i) => x - xs[i]!);
  const slope = ys.slice(1).map((y, i) => (y - ys[i]!) / dx[i]!);
  const tangent: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i += 1) {
    tangent.push(slope[i - 1]! * slope[i]! <= 0 ? 0 : (slope[i - 1]! + slope[i]!) / 2);
  }
  tangent.push(slope[n - 2]!);
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i]! / slope[i]!;
    const b = tangent[i + 1]! / slope[i]!;
    const h = Math.hypot(a, b);
    if (h > 3) {
      tangent[i] = (3 * a * slope[i]!) / h;
      tangent[i + 1] = (3 * b * slope[i]!) / h;
    }
  }
  let d = `M${xs[0]},${ys[0]}`;
  for (let i = 0; i < n - 1; i += 1) {
    const step = dx[i]! / 3;
    d += ` C${xs[i]! + step},${ys[i]! + tangent[i]! * step} ${xs[i + 1]! - step},${ys[i + 1]! - tangent[i + 1]! * step} ${xs[i + 1]},${ys[i + 1]}`;
  }
  return d;
}

/**
 * Growth curves with a few series to switch between. The curve is drawn in a stretched SVG while
 * every label is plain text on top, so nothing is squashed or cut off at any size.
 */
export function GrowthCurve({ series, className }: { series: CurveSeries[]; className?: string }) {
  const [activeId, setActiveId] = React.useState(series[0]?.id);
  const [hover, setHover] = React.useState<number | null>(null);
  const active = series.find((item) => item.id === activeId) ?? series[0];
  if (!active) return null;

  const values = active.points.map((point) => point.value);
  const max = Math.max(...values, 0);
  const top = max > 0 ? max * 1.12 : 1;
  const count = active.points.length;
  const xs = active.points.map((_, index) => (count === 1 ? 50 : (index / (count - 1)) * 100));
  const ys = values.map((value) => 100 - (value / top) * 100);
  const line = curvePath(xs, ys);
  const area = line ? `${line} L${xs[count - 1] ?? 100},100 L${xs[0] ?? 0},100 Z` : "";
  const empty = max === 0;
  const first = values[0] ?? 0;
  const last = values[count - 1] ?? 0;
  const gradientId = `grow-${active.id}`;
  const shown = hover ?? count - 1;
  const ticks = [0, 0.5, 1].map((fraction) => top * fraction);

  function onMove(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / Math.max(1, box.width);
    setHover(Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1)))));
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="no-scrollbar flex shrink-0 gap-5 overflow-x-auto border-b border-black/10">
        {series.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveId(item.id);
              setHover(null);
            }}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 py-2 text-sm font-medium transition-colors",
              item.id === active.id ? "border-emerald-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex shrink-0 items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-muted-foreground">{active.caption}</p>
          <p className="font-display mt-0.5 text-2xl font-semibold tabular-nums leading-none">{fmt(values[shown] ?? 0, active.money)}</p>
        </div>
        <p className="shrink-0 text-right text-[11px] text-muted-foreground">
          {active.points[shown]?.label || ""}
          {hover === null && first !== last ? (
            <span className={cn("ml-2 font-semibold", last >= first ? "text-emerald-700" : "text-destructive")}>
              {last >= first ? "+" : "-"}
              {fmt(Math.abs(last - first), active.money)}
            </span>
          ) : null}
        </p>
      </div>

      <div className="relative mt-2 min-h-[7rem] flex-1">
        {/* y labels */}
        <div className="pointer-events-none absolute inset-y-0 left-0 flex w-10 flex-col justify-between pb-5 pt-1 text-[10px] tabular-nums text-muted-foreground">
          {[...ticks].reverse().map((tick, index) => (
            <span key={index} className="leading-none">
              {fmt(tick, active.money)}
            </span>
          ))}
        </div>

        <div className="absolute bottom-5 left-11 right-1 top-1 touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {[0, 50, 100].map((position) => (
            <div key={position} className="absolute inset-x-0 border-t border-dashed border-black/10" style={{ top: `${position}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" role="img" aria-label={active.label}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={active.color} stopOpacity="0.28" />
                <stop offset="100%" stopColor={active.color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {area ? <path d={area} fill={`url(#${gradientId})`} /> : null}
            {line ? (
              <path d={line} fill="none" stroke={active.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            ) : null}
          </svg>
          {!empty && ys[shown] !== undefined ? (
            <>
              <div className="absolute inset-y-0 w-px bg-black/15" style={{ left: `${xs[shown]}%` }} />
              <div
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{ left: `${xs[shown]}%`, top: `${ys[shown]}%`, backgroundColor: active.color }}
              />
            </>
          ) : null}
          {empty ? <p className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Nothing yet in this range</p> : null}
        </div>

        {/* x labels */}
        <div className="pointer-events-none absolute bottom-0 left-11 right-1 flex justify-between text-[10px] text-muted-foreground">
          <span>{active.points[0]?.label}</span>
          <span>{active.points[Math.floor((count - 1) / 2)]?.label}</span>
          <span>{active.points[count - 1]?.label}</span>
        </div>
      </div>
    </div>
  );
}
