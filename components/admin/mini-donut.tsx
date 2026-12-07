"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type MiniSlice = { label: string; value: number; color: string; display?: string };

const R = 38;
const C = 2 * Math.PI * R;

/** A small donut with its total in the middle and a short legend beside it. */
export function MiniDonut({
  title,
  slices,
  centerLabel,
  centerValue,
  className,
}: {
  title: string;
  slices: MiniSlice[];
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
    <div className={cn("min-w-0", className)}>
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{title}</h3>
      <div className="mt-2 flex items-center gap-3">
        <div className="relative size-[4.5rem] shrink-0 sm:size-20">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={title}>
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(0,0,0,0.07)" strokeWidth="12" />
            {visible.map((slice, index) => {
              const share = (slice.value / total) * C;
              const length = Math.max(0, share - (visible.length > 1 ? 1.6 : 0));
              const start = offset;
              offset += share;
              return (
                <circle
                  key={slice.label}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="12"
                  strokeDasharray={`${ready ? length : 0} ${C}`}
                  strokeDashoffset={-start}
                  style={{ transition: "stroke-dasharray 900ms cubic-bezier(0.22, 1, 0.36, 1)", transitionDelay: `${index * 90}ms` }}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
            <span className="text-sm font-semibold tabular-nums sm:text-base">{centerValue}</span>
            <span className="mt-0.5 text-[8px] uppercase tracking-wider text-muted-foreground">{centerLabel}</span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-1 text-xs">
          {slices.slice(0, 4).map((slice) => (
            <li key={slice.label} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                <span className="truncate text-muted-foreground">{slice.label}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">{slice.display ?? slice.value.toLocaleString("en-NG")}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
