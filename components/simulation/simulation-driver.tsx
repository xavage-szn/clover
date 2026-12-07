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
            if ((body.events ?? []).length > 0) router.refresh();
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

  // It runs quietly in the background. Nothing is shown on screen.
  return null;
}
