"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type DonutSlice = { label: string; value: number; color: string; display?: string };

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 2.2; // small visual gap between slices, in path units

/**
 * Donut chart drawn with SVG. Slices sweep in once on mount. Shows a quiet empty ring
 * when there is no data yet.
 */
export function DonutChart({
  title,
  caption,
  slices,
  centerValue,
  centerLabel,
  className,
}: {
  title: string;
  caption?: string;
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  className?: string;
}) {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const visible = slices.filter((slice) => slice.value > 0);
  const total = visible.reduce((sum, slice) => sum + slice.value, 0);
  let offset = 0;

  return (
    <div className={cn("flex flex-col", className)}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {caption ? <p className="mt-0.5 text-xs text-muted-foreground">{caption}</p> : null}

      <div className="mt-5 flex items-center gap-5">
        <div className="relative size-36 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={title}>
            <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="rgba(0,0,0,0.07)" strokeWidth="11" />
            {visible.map((slice, index) => {
              const share = (slice.value / total) * CIRCUMFERENCE;
              const length = Math.max(0, share - (visible.length > 1 ? GAP : 0));
              const start = offset;
              offset += share;
              return (
                <circle
                  key={slice.label}
                  cx="50"
                  cy="50"
                  r={RADIUS}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="11"
                  strokeLinecap="butt"
                  strokeDasharray={`${ready ? length : 0} ${CIRCUMFERENCE}`}
                  strokeDashoffset={-start}
                  style={{
                    transition: "stroke-dasharray 1100ms cubic-bezier(0.22, 1, 0.36, 1)",
                    transitionDelay: `${index * 120}ms`,
                  }}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-semibold tabular-nums leading-tight">{centerValue}</span>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{centerLabel}</span>
          </div>
        </div>

        <ul className="min-w-0 flex-1 space-y-2 text-sm">
          {slices.map((slice) => (
            <li key={slice.label} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                <span className="truncate text-muted-foreground">{slice.label}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {slice.display ?? slice.value.toLocaleString("en-NG")}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
