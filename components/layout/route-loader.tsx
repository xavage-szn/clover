"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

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

function LoaderMark() {
  return (
    <div className="relative w-[min(36vw,9.5rem)] select-none" style={{ aspectRatio: "1564 / 429" }}>
      {/* Wordmark without the V */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/clover-wordmark.png"
        alt="Clover"
        className="absolute inset-0 h-full w-full"
        draggable={false}
      />
      {/* The V sprouts from its base, then sways with a green light passing through it */}
      <div aria-hidden className="loader-v absolute inset-0" />
    </div>
  );
}

/**
 * Loader that plays directly on the page background: the current page content steps aside,
 * the Clover logo fades up into the center, the V sprouts and sways, then the logo sinks back
 * into the background as the next page's content fades in. It runs on in-app link navigation,
 * after signing in, and on demand through useLoader(). It does not play on the first visit.
 */
export function RouteLoaderProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [phase, setPhase] = React.useState<Phase>("hidden");

  const phaseRef = React.useRef<Phase>("hidden");
  const startedAt = React.useRef(0);
  const minMs = React.useRef(NAVIGATION_MS);
  const manualHolds = React.useRef(0);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastPath = React.useRef(pathname);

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

  // A finished navigation: reveal the new page.
  React.useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (phaseRef.current === "hidden" || phaseRef.current === "out") {
      // Programmatic navigation (no link click started the loader): play a short pass.
      show(NAVIGATION_MS);
    }
    hide();
  }, [pathname, show, hide]);

  // Link clicks start the loader right away, before the next page has loaded.
  React.useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Only page changes are tracked; same-page query or hash links never end the loader.
      if (url.pathname === window.location.pathname) return;
      show(NAVIGATION_MS);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [show]);

  const api = React.useMemo<LoaderApi>(
    () => ({
      navigate: () => show(NAVIGATION_MS),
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
