"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Parts = { days: number; hours: number; minutes: number; seconds: number };

function split(totalSeconds: number): Parts {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return {
    days: Math.floor(safe / 86_400),
    hours: Math.floor((safe % 86_400) / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

export type FlipClockProps = {
  /** "seconds" runs the clock from a number of seconds. */
  mode?: "seconds";
  /** Starting number of seconds. Counts down by default. */
  seconds: number;
  /** Count up from `seconds` instead of down to zero. */
  countUp?: boolean;
  /** Colour of the flip cards (dark theme) or of the digits (light theme). */
  accentColor?: string;
  theme?: "dark" | "light";
  /** Scale of the clock. 1 is compact, 3 is large. */
  size?: number;
  className?: string;
};

function Unit({
  value,
  label,
  accentColor,
  theme,
  size,
}: {
  value: number;
  label: string;
  accentColor: string;
  theme: "dark" | "light";
  size: number;
}) {
  const text = String(value).padStart(2, "0");
  const dark = theme === "dark";
  return (
    <div className="flex flex-col items-center" style={{ gap: `${size * 0.35}rem` }}>
      <div
        className="relative flex items-center justify-center overflow-hidden font-bold tabular-nums"
        style={{
          perspective: "400px",
          minWidth: `${size * 2.1}rem`,
          height: `${size * 2.7}rem`,
          padding: `0 ${size * 0.35}rem`,
          fontSize: `${size * 1.45}rem`,
          borderRadius: `${size * 0.35}rem`,
          backgroundColor: dark ? accentColor : "rgba(255,255,255,0.9)",
          color: dark ? "#ffffff" : accentColor,
          boxShadow: dark ? "0 6px 18px -6px rgba(0,0,0,0.45)" : "0 4px 14px -6px rgba(0,0,0,0.25)",
        }}
      >
        {/* the lighter top half and the hinge line make it read as a flip card */}
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
          style={{ backgroundColor: dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.04)" }}
        />
        <span className="flip-digit leading-none" key={text}>
          {text}
        </span>
        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-black/60" />
        <span
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 rounded-r-full bg-black/40"
          style={{ width: `${size * 0.22}rem`, height: `${size * 0.4}rem` }}
        />
        <span
          className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 rounded-l-full bg-black/40"
          style={{ width: `${size * 0.22}rem`, height: `${size * 0.4}rem` }}
        />
      </div>
      <span
        className="font-semibold uppercase tracking-widest text-slate-500"
        style={{ fontSize: `${Math.max(0.6, size * 0.24)}rem` }}
      >
        {label}
      </span>
    </div>
  );
}

/** A flip clock of days, hours, minutes and seconds, drawn straight on the page background. */
export function FlipClock({
  mode = "seconds",
  seconds,
  countUp = false,
  accentColor = "#002b0e",
  theme = "dark",
  size = 2,
  className,
}: FlipClockProps) {
  const [parts, setParts] = React.useState<Parts>(() => split(seconds));

  React.useEffect(() => {
    const origin = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - origin) / 1000;
      setParts(split(countUp ? seconds + elapsed : seconds - elapsed));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [mode, seconds, countUp]);

  return (
    <div
      className={cn("flex items-start justify-center", className)}
      style={{ gap: `${size * 0.5}rem` }}
      role="timer"
      aria-live="off"
    >
      <Unit value={parts.days} label="Days" accentColor={accentColor} theme={theme} size={size} />
      <Unit value={parts.hours} label="Hours" accentColor={accentColor} theme={theme} size={size} />
      <Unit value={parts.minutes} label="Minutes" accentColor={accentColor} theme={theme} size={size} />
      <Unit value={parts.seconds} label="Seconds" accentColor={accentColor} theme={theme} size={size} />
    </div>
  );
}
