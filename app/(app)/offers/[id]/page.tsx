import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Clock3, MessageSquare, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient, getProfile, getSessionUser } from "@/lib/supabase/server";
import type { Listing, Offer, OfferMessage, Profile } from "@/lib/types";
import { cn, formatCurrency, formatDateTime, formatRuntime } from "@/lib/utils";
import { BotBadge, BotTyping } from "@/components/offers/bot-watcher";
import { runBotReply } from "@/lib/bot-negotiation";
import { isBotEmail } from "@/lib/bots";
import { OfferResponsePanel, OfferStatusPill } from "../offer-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Offer negotiation",
};

type PersonRef = { id: string; full_name: string; email?: string | null };

function snapshotTerms(snapshot: Record<string, unknown>) {
  const parts: string[] = [];
  const amount = Number(snapshot.amount);
  if (Number.isFinite(amount) && amount > 0) parts.push(formatCurrency(amount));

  const equity = Number(snapshot.equity_offered);
  if (Number.isFinite(equity) && equity > 0) parts.push(`${equity}% equity`);

  const gain = Number(snapshot.fixed_gain_rate);
  if (Number.isFinite(gain) && gain > 0) parts.push(`${gain}% fixed gain`);

  if (typeof snapshot.status === "string" && snapshot.status.length > 0) {
    parts.push(snapshot.status.replace(/_/g, " "));
  }
  return parts;
}

export default async function OfferDetailPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/offers/${params.id}`)}`);

  const profile = (await getProfile()) as Profile | null;
  const supabase = createClient();

  const { data: offerData } = await supabase
    .from("offers")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  const offer = offerData as unknown as Offer | null;
  if (!offer) notFound();

  const isParticipant = user.id === offer.investor_id || user.id === offer.farmer_id;
  if (!isParticipant && profile?.role !== "admin") notFound();

  const [{ data: listingData }, { data: peopleData }, { data: messagesData }] = await Promise.all([
    supabase.from("listings").select("*").eq("id", offer.listing_id).maybeSingle(),
    supabase.from("profiles").select("id, full_name, email").in("id", [offer.investor_id, offer.farmer_id]),
    supabase
      .from("offer_messages")
      .select("*")
      .eq("offer_id", offer.id)
      .order("created_at", { ascending: true }),
  ]);

  const listing = listingData as unknown as Listing | null;
  const messages = (messagesData ?? []) as unknown as OfferMessage[];
  const people = new Map<string, PersonRef>();
  (peopleData ?? []).forEach((item) => {
    const person = item as unknown as PersonRef;
    people.set(person.id, person);
  });

  const investorName = people.get(offer.investor_id)?.full_name ?? "Investor";
  const farmerName = people.get(offer.farmer_id)?.full_name ?? "Farmer";
  const isFarmer = user.id === offer.farmer_id;
  const isOpen = offer.status === "pending" || offer.status === "countered";

  // Bot farmers are the demo farmers; they answer the investor automatically.
  const botIds = new Set<string>();
  people.forEach((person) => {
    if (isBotEmail(person.email)) botIds.add(person.id);
  });
  const farmerIsBot = botIds.has(offer.farmer_id);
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
        ? `${offer.fixed_gain_rate}% fixed gain`
        : "Return terms to be agreed";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/offers"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to offers
      </Link>

      <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Offer negotiation
          </p>
          <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
            {listing?.title ?? "Opportunity"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {investorName} → {farmerName}{farmerIsBot ? <BotBadge /> : null} · Started {formatDateTime(offer.created_at)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <OfferStatusPill status={offer.status} />
          <p className="text-2xl font-semibold tabular-nums">{formatCurrency(offer.amount)}</p>
          {listing ? (
            <Link
              href={`/listings/${listing.id}`}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              View opportunity <ArrowUpRight className="size-3" />
            </Link>
          ) : null}
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <Card className="bg-white/85 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-base">Current terms</CardTitle>
              <CardDescription>The terms both parties are negotiating from</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="mt-1 font-semibold tabular-nums">{formatCurrency(offer.amount)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {listing ? (listing.funding_model === "fixed_gain" ? "Loan gain" : listing.funding_model === "shares" ? "Shares" : "Equity") : "Terms"}
                </p>
                <p className="mt-1 font-semibold">{returnTerms}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Duration</p>
                <p className="mt-1 font-semibold">{listing ? formatRuntime(listing.duration_minutes) : "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last updated</p>
                <p className="mt-1 font-semibold">{formatDateTime(offer.updated_at)}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/85 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="size-4" />
                Conversation
              </CardTitle>
              <CardDescription>
                Every message includes the terms proposed at the time it was sent.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {messages.length > 0 ? (
                <div className="space-y-4">
                  {messages.map((message) => {
                    const sender = people.get(message.sender_id);
                    const senderName =
                      sender?.full_name ??
                      (message.sender_id === offer.investor_id ? investorName : farmerName);
                    const terms = snapshotTerms(message.offer_snapshot ?? {});
                    const mine = message.sender_id === user.id;

                    return (
                      <div
                        key={message.id}
                        className={cn(
                          "rounded-lg border bg-white/80 p-4",
                          mine && "border-black/25 bg-white"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium">
                            {senderName}
                            {botIds.has(message.sender_id) ? <BotBadge /> : null}
                            {mine ? (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">You</span>
                            ) : null}
                          </p>
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock3 className="size-3" />
                            {formatDateTime(message.created_at)}
                          </span>
                        </div>
                        {terms.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {terms.map((term, index) => (
                              <Badge key={`${term}-${index}`} variant="outline" className="bg-secondary/40">
                                {term}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
                      </div>
                    );
                  })}
                  {awaitingBot ? <BotTyping farmerName={farmerName} /> : null}
                </div>
              ) : (
                <EmptyState
                  icon={MessageSquare}
                  title="No messages yet"
                  description="Messages and proposed terms will appear here once the parties respond."
                />
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {isOpen && isParticipant ? (
            <OfferResponsePanel
              key={`${offer.id}-${offer.updated_at}`}
              offerId={offer.id}
              status={offer.status}
              isFarmer={isFarmer}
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
                    ? "The agreed investment is recorded and funds remain in the farmer's escrow."
                    : offer.status === "rejected"
                      ? "This negotiation is closed. The reserved funds were returned to the investor's wallet."
                      : "Only the parties in this negotiation can respond."}
                </CardDescription>
              </CardHeader>
            </Card>
          )}

          <div className="rounded-lg border bg-white/70 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1.5 font-medium text-foreground">How offers work</p>
            Funds are reserved in escrow while terms are discussed. Accepting records the investment;
            rejecting returns the funds to the investor immediately.
          </div>
        </aside>
      </div>
    </div>
  );
}
