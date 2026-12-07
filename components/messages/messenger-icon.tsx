"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Rpc = {
  rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
  channel: (name: string) => {
    on: (type: "postgres_changes", filter: Record<string, string>, callback: () => void) => { subscribe: () => unknown };
  };
  removeChannel: (channel: unknown) => unknown;
};

/** The messenger shortcut. A badge counts messages you have received and not opened yet. */
export function MessengerIcon({ userId, className }: { userId: string; className?: string }) {
  const pathname = usePathname();
  const [count, setCount] = React.useState(0);

  const load = React.useCallback(async () => {
    try {
      const supabase = createClient() as unknown as Rpc;
      const { data, error } = await supabase.rpc("unread_message_count");
      setCount(error ? 0 : Number(data ?? 0));
    } catch {
      setCount(0);
    }
  }, []);

  // Refresh when you move around (opening a conversation clears its messages), and every few seconds.
  React.useEffect(() => {
    void load();
    const soon = window.setTimeout(() => void load(), 1500);
    const timer = window.setInterval(() => void load(), 12_000);
    return () => {
      window.clearTimeout(soon);
      window.clearInterval(timer);
    };
  }, [load, pathname]);

  // A new message arrives: update straight away.
  React.useEffect(() => {
    // Live updates are a bonus: if they cannot start, the timer above still keeps the badge fresh.
    try {
      const supabase = createClient() as unknown as Rpc;
      const channel = supabase
        .channel(`unread-${userId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "offer_messages" }, () => void load())
        .subscribe();
      return () => {
        void supabase.removeChannel(channel);
      };
    } catch {
      return undefined;
    }
  }, [userId, load]);

  return (
    <Link
      href="/messages"
      aria-label={count > 0 ? `Messages, ${count} unread` : "Messages"}
      className={cn("relative rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5", className)}
    >
      <MessageCircle className="size-5" />
      {count > 0 ? (
        <span className="absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-white">
          {count > 9 ? "9+" : count}
        </span>
      ) : null}
    </Link>
  );
}
