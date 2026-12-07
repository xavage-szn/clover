"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Two panes on desktop: the inbox on the left and the open conversation on the right.
 * On a phone only one shows at a time: the inbox, or the conversation you opened.
 */
export function MessagesShell({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  const inThread = pathname !== "/messages" && pathname.startsWith("/messages/");

  return (
    <div className="grid h-full min-h-0 gap-0 lg:grid-cols-[320px_minmax(0,1fr)]">
      <section className={cn("h-full min-h-0 min-w-0 lg:border-r lg:border-black/10", inThread && "hidden lg:block")} aria-label="Conversations">
        {list}
      </section>
      <section className={cn("h-full min-h-0 min-w-0 lg:pl-6", !inThread && "hidden lg:block")} aria-label="Conversation">
        {children}
      </section>
    </div>
  );
}
