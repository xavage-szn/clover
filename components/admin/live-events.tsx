"use client";

import * as React from "react";
import { Bot } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PlatformEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

const GROUPS: { value: string; label: string; prefixes: string[] }[] = [
  { value: "all", label: "All", prefixes: [] },
  { value: "money", label: "Money", prefixes: ["investment.", "pool.", "funds.", "offer."] },
  { value: "projects", label: "Projects", prefixes: ["listing."] },
  { value: "people", label: "People", prefixes: ["user."] },
  { value: "votes", label: "Votes", prefixes: ["vote."] },
  { value: "reviews", label: "Reviews", prefixes: ["review."] },
  { value: "disputes", label: "Disputes", prefixes: ["dispute."] },
  { value: "admin", label: "Admin", prefixes: ["admin."] },
];

const TONE: Record<string, string> = {
  investment: "bg-emerald-500",
  pool: "bg-emerald-500",
  funds: "bg-sky-500",
  offer: "bg-sky-500",
  listing: "bg-violet-500",
  user: "bg-amber-500",
  vote: "bg-slate-400",
  review: "bg-yellow-500",
  dispute: "bg-red-500",
  admin: "bg-black",
};

const MAX_ROWS = 200;

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** The platform's event stream. New events appear the moment the database records them. */
export function LiveEvents({ initial }: { initial: PlatformEvent[] }) {
  const [events, setEvents] = React.useState<PlatformEvent[]>(initial);
  const [group, setGroup] = React.useState("all");
  const [hideBots, setHideBots] = React.useState(false);
  const [live, setLive] = React.useState(false);

  React.useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-events")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "platform_events" }, (payload) => {
        const row = payload.new as PlatformEvent;
        setEvents((current) => (current.some((item) => item.id === row.id) ? current : [row, ...current].slice(0, MAX_ROWS)));
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const prefixes = GROUPS.find((item) => item.value === group)?.prefixes ?? [];
  const shown = events.filter(
    (event) => (prefixes.length === 0 || prefixes.some((prefix) => event.kind.startsWith(prefix))) && !(hideBots && event.is_bot)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {GROUPS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setGroup(item.value)}
            aria-pressed={group === item.value}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              group === item.value ? "border-emerald-700 bg-emerald-700 text-white" : "border-black/10 bg-white/80 hover:bg-white"
            )}
          >
            {item.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={hideBots} onChange={(event) => setHideBots(event.target.checked)} />
          Hide bot activity
        </label>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn("size-2 rounded-full", live ? "animate-pulse bg-emerald-500" : "bg-slate-300")} />
          {live ? "Live" : "Connecting…"}
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border bg-white/70 p-6 text-center text-sm text-muted-foreground">
          No events yet. Activity appears here as it happens.
        </p>
      ) : (
        <ul className="divide-y divide-black/10 rounded-lg border bg-white/80">
          {shown.map((event) => (
            <li key={event.id} className="flex items-start gap-3 px-4 py-3">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE[event.kind.split(".")[0] ?? ""] ?? "bg-slate-300")} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{event.summary}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-mono">{event.kind}</span>
                  {event.is_bot ? (
                    <span className="inline-flex items-center gap-1">
                      <Bot className="size-3" /> bot
                    </span>
                  ) : null}
                </p>
              </div>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{timeLabel(event.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
