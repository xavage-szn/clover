"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TABLES = ["listings", "disbursement_requests", "disbursement_votes", "pool_events", "investments", "offers", "offer_messages", "loans"] as const;

/**
 * Refreshes the page's server data when the market changes, even if another tab or the
 * scheduler caused the change. Falls back to a slow poll if realtime is unavailable.
 */
export function LiveRefresh({ pollSeconds = 20 }: { pollSeconds?: number }) {
  const router = useRouter();

  React.useEffect(() => {
    // A missing public setting must never take the whole page down; the slow poll still keeps it fresh.
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      supabase = null;
    }
    let pending: number | undefined;
    const refresh = () => {
      if (pending) return;
      pending = window.setTimeout(() => {
        pending = undefined;
        if (document.visibilityState === "visible") router.refresh();
      }, 1500);
    };

    const channel = supabase?.channel("clover-live") ?? null;
    if (channel) {
      let listening = channel;
      for (const table of TABLES) {
        listening = listening.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
      }
      listening.subscribe();
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, pollSeconds * 1000);

    return () => {
      if (pending) window.clearTimeout(pending);
      window.clearInterval(poll);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [router, pollSeconds]);

  return null;
}
