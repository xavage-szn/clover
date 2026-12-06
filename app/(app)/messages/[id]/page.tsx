import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import { BotBadge, BotTyping } from "@/components/offers/bot-watcher";
import { MessageComposer } from "@/components/messages/message-composer";
import { ScrollAnchor } from "@/components/messages/scroll-anchor";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getProfile, getSessionUser } from "@/lib/supabase/server";
import { runBotReply } from "@/lib/bot-negotiation";
import { isBotEmail } from "@/lib/bots";
import type { Listing, Offer, OfferMessage, Profile } from "@/lib/types";
import { cn, formatCurrency, formatDateTime, formatRuntime } from "@/lib/utils";
import { OfferResponsePanel, OfferStatusPill } from "../../offers/offer-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Conversation" };

type Person = { id: string; full_name: string; email: string };

function snapshotTerms(snapshot: Record<string, unknown>) {
  const parts: string[] = [];
  const amount = Number(snapshot.amount);
  if (Number.isFinite(amount) && amount > 0) parts.push(formatCurrency(amount));
  const equity = Number(snapshot.equity_offered);
  if (Number.isFinite(equity) && equity > 0) parts.push(`${equity}% equity`);
  const gain = Number(snapshot.fixed_gain_rate);
  if (Number.isFinite(gain) && gain > 0) parts.push(`${gain}% loan gain`);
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
    admin.from("profiles").select("id, full_name, email").in("id", [offer.investor_id, offer.farmer_id]),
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

  const returnTerms =
    listing?.funding_model === "shares"
      ? `${formatCurrency(Number(listing.share_price))} per share, dividends on profit`
      : offer.equity_offered !== null
        ? `${offer.equity_offered}% equity`
        : offer.fixed_gain_rate !== null
          ? `${offer.fixed_gain_rate}% loan gain`
          : "Return terms to be agreed";

  const termsLabel = listing
    ? listing.funding_model === "fixed_gain"
      ? "Loan gain"
      : listing.funding_model === "shares"
        ? "Shares"
        : "Equity"
    : "Terms";

  return (
    <div className="space-y-4">
      <Link
        href="/messages"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground lg:hidden"
      >
        <ArrowLeft className="size-4" />
        All conversations
      </Link>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white/85 shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold">
                {counterpartName}
                {isBotEmail(counterpart?.email) ? <BotBadge /> : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {listing?.title ?? "Opportunity"} · started {formatDateTime(offer.created_at)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <OfferStatusPill status={offer.status} />
              <span className="text-sm font-semibold tabular-nums">{formatCurrency(offer.amount)}</span>
            </div>
          </header>

          <div className="max-h-[calc(100dvh-22rem)] min-h-[16rem] space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p>
            ) : null}
            {messages.map((message) => {
              const mine = message.sender_id === user.id;
              const terms = snapshotTerms(message.offer_snapshot ?? {});
              return (
                <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                      mine ? "rounded-br-md bg-emerald-700 text-white" : "rounded-bl-md border bg-white"
                    )}
                  >
                    {terms.length > 0 ? (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {terms.map((term, index) => (
                          <Badge
                            key={`${term}-${index}`}
                            variant="outline"
                            className={cn(mine ? "border-white/30 bg-white/15 text-white" : "bg-secondary/40")}
                          >
                            {term}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                    <p className="whitespace-pre-wrap leading-relaxed">{message.body}</p>
                    <p className={cn("mt-1 text-right text-[10px] tabular-nums", mine ? "text-white/70" : "text-muted-foreground")}>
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
            <p className="border-t px-4 py-3 text-center text-xs text-muted-foreground">
              {isParticipant ? "This negotiation is closed." : "You are viewing this conversation as an admin."}
            </p>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Card className="bg-white/85 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Current terms</CardTitle>
              <CardDescription>What you are both negotiating from</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(offer.amount)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{termsLabel}</p>
                <p className="mt-0.5 font-semibold">{returnTerms}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Runs for</p>
                <p className="mt-0.5 font-semibold">{listing ? formatRuntime(listing.duration_minutes) : "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Updated</p>
                <p className="mt-0.5 font-semibold">{clock(offer.updated_at)}</p>
              </div>
              {listing ? (
                <Link
                  href={`/listings/${listing.id}`}
                  className="col-span-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  View opportunity <ArrowUpRight className="size-3" />
                </Link>
              ) : null}
            </CardContent>
          </Card>

          {isOpen && isParticipant ? (
            <OfferResponsePanel
              key={`${offer.id}-${offer.updated_at}`}
              offerId={offer.id}
              status={offer.status}
              isFarmer={iAmFarmer}
              canAct={isParticipant}
              waitingOnOther={offer.updated_by === user.id}
              fundingModel={listing?.funding_model ?? "equity"}
              currentTerms={{
                amount: Number(offer.amount),
                equityOffered: offer.equity_offered === null ? null : Number(offer.equity_offered),
                fixedGainRate: offer.fixed_gain_rate === null ? null : Number(offer.fixed_gain_rate),
                durationMonths: offer.duration_months,
              }}
            />
          ) : (
            <Card className="bg-white/90 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4" />
                  {offer.status === "accepted" ? "Offer accepted" : offer.status === "rejected" ? "Offer rejected" : "View-only"}
                </CardTitle>
                <CardDescription>
                  {offer.status === "accepted"
                    ? "The agreed investment is recorded and funds remain in the farmer's escrow. You can keep chatting here."
                    : offer.status === "rejected"
                      ? "This negotiation is closed. The reserved funds were returned to the investor's wallet."
                      : "Only the parties in this negotiation can respond."}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
