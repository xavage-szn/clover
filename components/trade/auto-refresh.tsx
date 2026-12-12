"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/** Re-reads the page's server data on a short timer, so prices and trades stay live. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  // Never faster than every 8 seconds: each refresh reloads the page's data from the database.
  const every = Math.max(8, seconds);
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every * 1000);
    return () => window.clearInterval(timer);
  }, [router, every]);
  return null;
}
