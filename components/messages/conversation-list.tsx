"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { Conversation } from "@/lib/messages";
import { cn, truncate } from "@/lib/utils";

function timeLabel(value: string) {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

/** The inbox: avatar, name and a preview of the last message, one row per person, divided by lines. */
export function ConversationList({ conversations }: { conversations: Conversation[] }) {
  const pathname = usePathname();

  if (conversations.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
        <MessageSquare className="size-8" strokeWidth={1.4} />
        <p className="mt-3 text-sm">No conversations yet</p>
      </div>
    );
  }

  return (
    <ul className="h-full divide-y divide-black/10 overflow-y-auto overscroll-contain border-y border-black/10 [scrollbar-width:none] lg:border-t-0 [&::-webkit-scrollbar]:hidden">
      {conversations.map((conversation) => {
        const active = pathname === `/messages/${conversation.id}`;
        const unread = conversation.unread > 0 && !active;
        return (
          <li key={conversation.id}>
            <Link
              href={`/messages/${conversation.id}`}
              aria-current={active ? "page" : undefined}
              className={cn("flex items-center gap-3 px-2 py-3.5 transition-colors hover:bg-white/40", active && "bg-white/50")}
            >
              <Avatar name={conversation.counterpartName} src={conversation.counterpartAvatar} className="size-12 text-sm" />
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-[15px]", unread ? "font-bold" : "font-semibold")}>{conversation.counterpartName}</p>
                <p className={cn("mt-0.5 truncate text-sm", unread ? "font-medium text-foreground" : "text-muted-foreground")}>
                  {conversation.lastFromMe ? "You: " : ""}
                  {conversation.lastMessage ? truncate(conversation.lastMessage, 60) : "No messages yet"}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                <span>{timeLabel(conversation.lastAt)}</span>
                {unread ? (
                  <span
                    className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-none text-white"
                    aria-label={`${conversation.unread} unread`}
                  >
                    {conversation.unread > 9 ? "9+" : conversation.unread}
                  </span>
                ) : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
