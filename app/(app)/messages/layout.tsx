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
    // The page fills the screen and never scrolls. Only the inbox and the open chat scroll inside it.
    <div className="mx-auto flex h-[calc(100dvh-12.5rem-env(safe-area-inset-top))] w-full max-w-6xl flex-col overflow-hidden lg:h-[calc(100dvh-8rem)]">
      <h1 className="shrink-0 pb-3 text-2xl font-semibold tracking-tight sm:text-3xl">Messages</h1>
      <div className="min-h-0 flex-1">
        <MessagesShell list={<ConversationList conversations={conversations} />}>{children}</MessagesShell>
      </div>
    </div>
  );
}
