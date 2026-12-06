"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Conversation } from "@/lib/messages";
import { cn, formatCurrency, truncate } from "@/lib/utils";
import { initials } from "@/lib/utils";

function timeLabel(value: string) {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

export function ConversationList({ conversations }: { conversations: Conversation[] }) {
  const pathname = usePathname();

  if (conversations.length === 0) {
    return (
      <div className="rounded-2xl border bg-white/80 p-8 text-center">
        <MessageSquare className="mx-auto size-7 text-slate-300" strokeWidth={1.6} />
        <p className="mt-3 text-sm font-semibold">No conversations yet</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          When you send or receive an offer, the conversation opens here.
        </p>
        <Link
          href="/listings"
          className="mt-4 inline-flex rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
        >
          Explore opportunities
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl border bg-white/85 shadow-sm">
      {conversations.map((conversation) => {
        const active = pathname === `/messages/${conversation.id}`;
        return (
          <li key={conversation.id}>
            <Link
              href={`/messages/${conversation.id}`}
              aria-current={active ? "page" : undefined}
              className={cn("flex gap-3 px-4 py-3.5 transition-colors hover:bg-emerald-50/60", active && "bg-emerald-50")}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                {initials(conversation.counterpartName)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={cn("truncate text-sm", conversation.unread > 0 && !active ? "font-bold" : "font-semibold")}>
                    {conversation.counterpartName}
                    {conversation.isBot ? (
                      <span className="ml-1.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                        Bot
                      </span>
                    ) : null}
                  </p>
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                    {conversation.unread > 0 && !active ? (
                      <span
                        className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-none text-white"
                        aria-label={`${conversation.unread} unread`}
                      >
                        {conversation.unread > 9 ? "9+" : conversation.unread}
                      </span>
                    ) : null}
                    {timeLabel(conversation.lastAt)}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">{conversation.listingTitle}</p>
                <p className="mt-0.5 truncate text-sm text-slate-600">
                  {conversation.lastFromMe ? <span className="text-muted-foreground">You: </span> : null}
                  {conversation.lastMessage ? truncate(conversation.lastMessage, 70) : "No messages yet"}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <StatusBadge status={conversation.status} />
                  <span className="text-xs font-medium tabular-nums">{formatCurrency(conversation.amount, { compact: true })}</span>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
