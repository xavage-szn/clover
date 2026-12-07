import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";

export const metadata: Metadata = { title: "Messages" };

export default function MessagesIndexPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
      <MessageSquare className="size-9" strokeWidth={1.4} />
      <p className="mt-3 text-sm">Select a conversation</p>
    </div>
  );
}
