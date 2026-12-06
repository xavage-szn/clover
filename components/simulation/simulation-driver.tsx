"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

type TickResponse = { ran?: boolean; events?: string[]; reason?: string };

/**
 * Keeps the simulated market moving while the app is open. It asks the server for a tick at
 * random 4 to 10 second intervals, only while this tab is visible. The database allows one tick
 * per few seconds across every tab, so opening several tabs does not speed anything up.
 */
export function SimulationDriver() {
  const router = useRouter();
  const [lastEvent, setLastEvent] = React.useState<string | null>(null);
  const [live, setLive] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function tick() {
      if (cancelled) return;
      if (document.visibilityState === "visible") {
        try {
          const response = await fetch("/api/sim/tick", { method: "POST", cache: "no-store" });
          if (response.ok) {
            const body = (await response.json()) as TickResponse;
            if (body.ran) setLive(true);
            // Explain a stalled market instead of failing silently.
            if (!body.ran && body.reason && !/too soon|busy/i.test(body.reason)) setLastEvent(body.reason);
            const events = body.events ?? [];
            if (events.length > 0) {
              setLastEvent(events[events.length - 1] ?? null);
              router.refresh();
            }
          }
        } catch {
          // A missed tick is harmless. The next one will catch up.
        }
      }
      if (!cancelled) timer = window.setTimeout(tick, 4000 + Math.random() * 6000);
    }

    timer = window.setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
    // The driver mounts once per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="pointer-events-none fixed bottom-24 left-3 z-40 max-w-[16rem] lg:bottom-4"
      aria-live="polite"
    >
      <div className="flex items-start gap-2 rounded-full border border-black/10 bg-white/90 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm backdrop-blur">
        <span className="relative mt-1 flex size-2 shrink-0">
          <span
            className={`absolute inline-flex size-full rounded-full ${live ? "animate-ping bg-emerald-400" : "bg-muted"} opacity-60`}
          />
          <span className={`relative inline-flex size-2 rounded-full ${live ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
        </span>
        <span className="min-w-0 truncate">
          {lastEvent ? lastEvent : live ? "Live simulated market" : "Starting market…"}
        </span>
      </div>
    </div>
  );
}
