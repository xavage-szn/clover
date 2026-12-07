import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, Handshake } from "lucide-react";
import { BotBadge, BotTyping } from "@/components/offers/bot-watcher";
import { MessageComposer } from "@/components/messages/message-composer";
import { ScrollAnchor } from "@/components/messages/scroll-anchor";
import { Avatar } from "@/components/ui/avatar";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getProfile, getSessionUser } from "@/lib/supabase/server";
import { runBotReply } from "@/lib/bot-negotiation";
import { isBotEmail } from "@/lib/bots";
import type { Listing, Offer, OfferMessage, Profile } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Conversation" };

type Person = { id: string; full_name: string; email: string; avatar_url: string | null };

function snapshotTerms(snapshot: Record<string, unknown>) {
  const parts: string[] = [];
  const amount = Number(snapshot.amount);
  if (Number.isFinite(amount) && amount > 0) parts.push(formatCurrency(amount));
  const equity = Number(snapshot.equity_offered);
  if (Number.isFinite(equity) && equity > 0) parts.push(`${equity}% equity`);
  const gain = Number(snapshot.fixed_gain_rate);
  if (Number.isFinite(gain) && gain > 0) parts.push(`${gain}% interest`);
  if (typeof snapshot.status === "string" && snapshot.status.length > 0) parts.push(snapshot.status.replace(/_/g, " "));
  return parts;
}

function clock(value: string) {
  return new Date(value).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export default async function ConversationPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/messages/${params.id}`)}`);
  const profile = (await getProfile()) as Profile | null;
  const supabase = createClient();

  const { data: offerData } = await supabase.from("offers").select("*").eq("id", params.id).maybeSingle();
  const offer = offerData as unknown as Offer | null;
  if (!offer) notFound();

  const isParticipant = user.id === offer.investor_id || user.id === offer.farmer_id;
  if (!isParticipant && profile?.role !== "admin") notFound();

  // Opening the conversation marks what the other person sent as read.
  if (isParticipant) {
    try {
      await (supabase as unknown as SupabaseClient).rpc("mark_conversation_read", { p_offer_id: offer.id });
    } catch {
      // Needs the latest SQL; the conversation still opens without it.
    }
  }

  const admin = createAdminClient() as unknown as SupabaseClient;
  const [{ data: listingData }, { data: peopleData }, { data: messagesData }] = await Promise.all([
    admin.from("listings").select("*").eq("id", offer.listing_id).maybeSingle(),
    admin.from("profiles").select("id, full_name, email, avatar_url").in("id", [offer.investor_id, offer.farmer_id]),
    supabase.from("offer_messages").select("*").eq("offer_id", offer.id).order("created_at", { ascending: true }),
  ]);

  const listing = listingData as unknown as Listing | null;
  const messages = (messagesData ?? []) as unknown as OfferMessage[];
  const people = new Map<string, Person>();
  ((peopleData ?? []) as Person[]).forEach((person) => people.set(person.id, person));

  const iAmFarmer = user.id === offer.farmer_id;
  const counterpartId = iAmFarmer ? offer.investor_id : offer.farmer_id;
  const counterpart = people.get(counterpartId);
  const counterpartName = counterpart?.full_name ?? (iAmFarmer ? "Investor" : "Farmer");
  const farmerIsBot = isBotEmail(people.get(offer.farmer_id)?.email);
  const isOpen = offer.status === "pending" || offer.status === "countered";

  const lastMessage = messages[messages.length - 1];
  const awaitingBot = isOpen && farmerIsBot && lastMessage?.sender_id === offer.investor_id;
  // If a reply never arrived (for example the server restarted), prompt it now.
  if (awaitingBot && Date.now() - new Date(lastMessage.created_at).getTime() > 20_000) {
    void runBotReply(offer.id);
  }

  const needsAction = isOpen && isParticipant && offer.updated_by !== user.id;

  return (
    // The header and the message box stay put. Only the messages scroll.
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-black/10 pb-3">
        <Link
          href="/messages"
          aria-label="All conversations"
          className="flex size-9 items-center justify-center rounded-full text-foreground/75 hover:bg-black/5 lg:hidden"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <Avatar name={counterpartName} src={counterpart?.avatar_url} className="size-10" />
        <p className="min-w-0 flex-1 truncate text-base font-semibold">
          {counterpartName}
          {isBotEmail(counterpart?.email) ? <BotBadge /> : null}
        </p>
        <Link
          href={`/offers/${offer.id}/deal`}
          aria-label="Deal terms"
          className="relative flex size-10 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-black/5"
        >
          <Handshake className="size-5" />
          {needsAction ? <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white" /> : null}
        </Link>
      </header>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {messages.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p> : null}
        {messages.map((message) => {
          const mine = message.sender_id === user.id;
          const terms = snapshotTerms(message.offer_snapshot ?? {});
          return (
            <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[82%] rounded-2xl px-4 py-2.5 text-sm",
                  mine ? "rounded-br-md bg-emerald-200 text-emerald-950" : "rounded-bl-md bg-black/70 text-white"
                )}
              >
                {terms.length > 0 ? (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {terms.map((term, index) => (
                      <span
                        key={`${term}-${index}`}
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium",
                          mine ? "bg-emerald-950/10" : "bg-white/15"
                        )}
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="whitespace-pre-wrap leading-relaxed">{message.body}</p>
                <p className={cn("mt-1 text-right text-[10px] tabular-nums", mine ? "text-emerald-900/60" : "text-white/60")}>
                  {clock(message.created_at)}
                </p>
              </div>
            </div>
          );
        })}
        {awaitingBot ? <BotTyping farmerName={counterpartName} /> : null}
        <ScrollAnchor trigger={messages.length} />
      </div>

      {isParticipant && offer.status !== "rejected" ? (
        <MessageComposer offerId={offer.id} askBotToReply={!iAmFarmer && farmerIsBot} />
      ) : (
        <p className="shrink-0 pt-3 text-center text-xs text-muted-foreground">
          {isParticipant ? "This negotiation is closed." : "You are viewing this conversation as an admin."}
        </p>
      )}
    </div>
  );
}
