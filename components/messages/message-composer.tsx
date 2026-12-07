"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, SendHorizontal } from "lucide-react";
import { requestBotReply } from "@/components/offers/bot-watcher";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };

/** The message box at the bottom of a conversation. Enter sends, Shift+Enter adds a line. */
export function MessageComposer({
  offerId,
  askBotToReply,
}: {
  offerId: string;
  /** True when the viewer is the investor and the farmer is a demo bot that replies by itself. */
  askBotToReply: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const supabase = createClient() as unknown as Rpc;
      const { error } = await supabase.rpc("send_offer_message", { p_offer_id: offerId, p_body: body });
      if (error) {
        toast({ title: "Message not sent", description: error.message, variant: "error" });
        return;
      }
      setText("");
      if (askBotToReply) requestBotReply(offerId);
      router.refresh();
    } catch (err) {
      toast({ title: "Message not sent", description: err instanceof Error ? err.message : "Please try again.", variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      className="flex shrink-0 items-end gap-2 pt-3"
    >
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void send();
          }
        }}
        rows={1}
        maxLength={1000}
        placeholder="Write a message"
        aria-label="Message"
        className="max-h-32 min-h-11 flex-1 resize-none rounded-full border border-black/10 bg-white/70 px-5 py-2.5 text-sm outline-none backdrop-blur focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
      />
      <button
        type="submit"
        disabled={busy || text.trim().length === 0}
        aria-label="Send message"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white transition-opacity disabled:opacity-40"
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <SendHorizontal className="size-5" />}
      </button>
    </form>
  );
}
