import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";

export const metadata: Metadata = { title: "Messages" };

export default function MessagesIndexPage() {
  return (
    <div className="flex min-h-[24rem] flex-col items-center justify-center rounded-2xl border bg-white/70 p-10 text-center">
      <MessageSquare className="size-9 text-slate-300" strokeWidth={1.5} />
      <p className="mt-4 text-base font-semibold">Pick a conversation</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        Choose one from the list to read it, reply, or change the terms of the deal.
      </p>
    </div>
  );
}
