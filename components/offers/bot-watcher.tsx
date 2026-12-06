"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/** Asks the server to have a bot farmer answer an offer. The reply arrives after a short pause. */
export function requestBotReply(offerId: string) {
  void fetch("/api/bot/respond", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ offerId }),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Shown while a bot farmer is preparing a reply. It shows a typing indicator and quietly refreshes
 * the conversation until the reply lands.
 */
export function BotTyping({ farmerName }: { farmerName: string }) {
  const router = useRouter();

  React.useEffect(() => {
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      router.refresh();
      if (ticks >= 24) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [router]);

  return (
    <div className="mt-5 flex items-center gap-3 text-sm text-muted-foreground" role="status" aria-live="polite">
      <span className="flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="size-1.5 animate-bounce rounded-full bg-emerald-600/70"
            style={{ animationDelay: `${dot * 140}ms` }}
          />
        ))}
      </span>
      <span>
        {farmerName} <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">Bot</span> is typing…
      </span>
    </div>
  );
}

export function BotBadge({ className }: { className?: string }) {
  return (
    <span
      className={
        "ml-1.5 inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200 " +
        (className ?? "")
      }
      title="Demo farmer that replies automatically"
    >
      Bot
    </span>
  );
}
