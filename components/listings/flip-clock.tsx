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

function Unit({ value, label, dark }: { value: number; label: string; dark?: boolean }) {
  const text = String(value).padStart(2, "0");
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={cn(
          "relative flex h-14 w-[3.6rem] items-center justify-center overflow-hidden rounded-xl text-[26px] font-bold tabular-nums shadow-md sm:h-16 sm:w-16 sm:text-3xl",
          dark ? "bg-emerald-800 text-white" : "bg-slate-900 text-white"
        )}
        style={{ perspective: "300px" }}
      >
        {/* the lighter top half and the hinge line make it read as a flip card */}
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/[0.07]" />
        <span className="flip-digit" key={text}>
          {text}
        </span>
        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-black/70" />
        <span className="pointer-events-none absolute left-0 top-1/2 size-1.5 -translate-y-1/2 rounded-r-full bg-black/40" />
        <span className="pointer-events-none absolute right-0 top-1/2 size-1.5 -translate-y-1/2 rounded-l-full bg-black/40" />
      </div>
      <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">{label}</span>
    </div>
  );
}

/**
 * A flip clock of days, hours, minutes and seconds. "down" counts to a moment in the future,
 * "up" counts the time that has passed since a moment.
 */
export function FlipClock({
  to,
  mode = "down",
  dark = false,
  className,
}: {
  to: string | null | undefined;
  mode?: "down" | "up";
  dark?: boolean;
  className?: string;
}) {
  const [parts, setParts] = React.useState<Parts | null>(null);

  React.useEffect(() => {
    if (!to) return;
    const target = new Date(to).getTime();
    const tick = () => setParts(split(mode === "down" ? (target - Date.now()) / 1000 : (Date.now() - target) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [to, mode]);

  const shown = parts ?? { days: 0, hours: 0, minutes: 0, seconds: 0 };
  return (
    <div className={cn("flex items-start justify-center gap-2 sm:gap-3", className)} role="timer" aria-live="off">
      <Unit value={shown.days} label="Days" dark={dark} />
      <Unit value={shown.hours} label="Hours" dark={dark} />
      <Unit value={shown.minutes} label="Minutes" dark={dark} />
      <Unit value={shown.seconds} label="Seconds" dark={dark} />
    </div>
  );
}
