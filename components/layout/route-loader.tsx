"use client";

import * as React from "react";
import { LoaderMark } from "@/components/layout/loader-mark";

type Phase = "in" | "out" | "hidden";

type LoaderApi = {
  /** Show the loader while work runs (a fetch, a payment redirect). Pair with stop(). */
  start: () => void;
  stop: () => void;
  /** Show the loader for a page change that is about to happen, such as after signing in. */
  navigate: () => void;
};

const LoaderContext = React.createContext<LoaderApi>({
  start: () => {},
  stop: () => {},
  navigate: () => {},
});

export function useLoader() {
  return React.useContext(LoaderContext);
}

const NAVIGATION_MS = 1300;
const EXIT_MS = 600;
const GIVE_UP_MS = 12000;

/**
 * A full-screen loader for work that has to finish before anything else makes sense, such as the
 * redirect to a payment page. Start it with useLoader().start() and end it with stop(). Moving
 * between pages never triggers it: those show an in-page loading state instead.
 */
export function RouteLoaderProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = React.useState<Phase>("hidden");

  const phaseRef = React.useRef<Phase>("hidden");
  const startedAt = React.useRef(0);
  const minMs = React.useRef(NAVIGATION_MS);
  const manualHolds = React.useRef(0);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  const setBoth = React.useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = React.useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const show = React.useCallback(
    (ms: number) => {
      clearTimers();
      minMs.current = ms;
      startedAt.current = performance.now();
      setBoth("in");
      timers.current.push(
        setTimeout(() => {
          manualHolds.current = 0;
          hideRef.current();
        }, GIVE_UP_MS)
      );
    },
    [clearTimers, setBoth]
  );

  const hide = React.useCallback(() => {
    if (phaseRef.current !== "in" || manualHolds.current > 0) return;
    const wait = Math.max(0, minMs.current - (performance.now() - startedAt.current));
    clearTimers();
    timers.current.push(
      setTimeout(() => {
        setBoth("out");
        timers.current.push(setTimeout(() => setBoth("hidden"), EXIT_MS));
      }, wait)
    );
  }, [clearTimers, setBoth]);

  const hideRef = React.useRef(hide);
  hideRef.current = hide;

  React.useEffect(() => clearTimers, [clearTimers]);

  const api = React.useMemo<LoaderApi>(
    () => ({
      // Page changes no longer play a loader. Each page shows its own loading state in place.
      navigate: () => {},
      start: () => {
        manualHolds.current += 1;
        if (phaseRef.current !== "in") show(NAVIGATION_MS);
      },
      stop: () => {
        manualHolds.current = Math.max(0, manualHolds.current - 1);
        hide();
      },
    }),
    [show, hide]
  );

  return (
    <LoaderContext.Provider value={api}>
      {/* Page content steps aside while loading so the logo plays on the bare background */}
      <div
        className={phase === "in" ? "pointer-events-none" : undefined}
        style={
          phase === "hidden"
            ? undefined
            : {
                opacity: phase === "in" ? 0 : 1,
                transition: phase === "in" ? "opacity 250ms ease-out" : `opacity ${EXIT_MS}ms ease-out 80ms`,
              }
        }
      >
        {children}
      </div>
      {phase !== "hidden" ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading"
          className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center"
        >
          <div className={phase === "in" ? "loader-logo-in" : "loader-logo-out"}>
            <LoaderMark />
          </div>
        </div>
      ) : null}
    </LoaderContext.Provider>
  );
}
