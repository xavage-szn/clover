import type { Metadata } from "next";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowUpRight, Bell } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Notification } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";
import { MarkAllRead } from "./mark-all-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const profile = await getProfile().catch(() => null);
  if (!profile) return null;

  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const notifications = (data ?? []) as unknown as Notification[];
  const unread = notifications.filter((item) => !item.read).length;

  return (
    <div className="mx-auto w-full max-w-2xl pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Activity</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {unread > 0 ? `${unread} unread` : "You're all caught up."}
          </p>
        </div>
        {unread > 0 ? <MarkAllRead userId={profile.id} /> : null}
      </header>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Offers, replies, deposits and investments will show up here."
          className="mt-8"
        />
      ) : (
        <ul className="mt-8 divide-y divide-black/10 border-y border-black/10">
          {notifications.map((item) => {
            const content = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "mt-2 size-2 shrink-0 rounded-full",
                    item.read ? "bg-black/10" : "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.6)]"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-base", item.read ? "font-medium" : "font-semibold")}>
                    {item.title}
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{item.body}</span>
                  <span className="mt-2 block text-xs text-muted-foreground">{formatDateTime(item.created_at)}</span>
                </span>
                {item.href ? <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground" /> : null}
              </>
            );
            return (
              <li key={item.id}>
                {item.href ? (
                  <Link href={item.href} className="flex gap-4 py-5 transition-colors hover:bg-white/30">
                    {content}
                  </Link>
                ) : (
                  <div className="flex gap-4 py-5">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
