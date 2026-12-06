import { redirect } from "next/navigation";
import { MessagesShell } from "@/components/messages/messages-shell";
import { ConversationList } from "@/components/messages/conversation-list";
import { loadConversations } from "@/lib/messages";
import { createClient, getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/signin?next=/messages");
  const conversations = await loadConversations(createClient(), user.id);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Messenger</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Talk with farmers and investors, adjust terms, and agree a deal. Every offer opens its own conversation.
        </p>
      </header>
      <MessagesShell list={<ConversationList conversations={conversations} />}>{children}</MessagesShell>
    </div>
  );
}
