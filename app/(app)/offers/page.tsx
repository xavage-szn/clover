import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Inbox, LayoutGrid, MessageSquare, Send, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { createClient, getProfile, getSessionUser } from "@/lib/supabase/server";
import type { FundingModel, Offer, Profile } from "@/lib/types";
import { formatCurrency, formatDateTime, truncate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Offers",
};

type ListingRef = { id: string; title: string; funding_model: FundingModel };
type PersonRef = { id: string; full_name: string };

type OfferRow = Offer & {
  listingTitle: string;
  counterpartyName: string;
  counterpartyRole: "Farmer" | "Investor";
};

function offerTerms(offer: Offer) {
  const parts = [formatCurrency(offer.amount)];
  if (offer.equity_offered !== null) parts.push(`${offer.equity_offered}% equity`);
  if (offer.fixed_gain_rate !== null) parts.push(`${offer.fixed_gain_rate}% fixed gain`);
  parts.push(`${offer.duration_months} months`);
  return parts.join(" · ");
}

function OfferCard({ offer, sent }: { offer: OfferRow; sent: boolean }) {
  return (
    <Card className="animate-fade-up bg-white/85 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="secondary">
            {sent ? `To ${offer.counterpartyRole}` : `From ${offer.counterpartyRole}`}
          </Badge>
          <StatusBadge status={offer.status} />
        </div>
        <CardTitle className="mt-3 text-lg leading-snug">
          <Link href={`/offers/${offer.id}`} className="hover:underline">
            {offer.listingTitle}
          </Link>
        </CardTitle>
        <p className="text-xs text-muted-foreground">{offer.counterpartyName}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm font-medium">{offerTerms(offer)}</p>
        <p className="line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">
          {offer.latest_message ? truncate(offer.latest_message, 120) : "No messages yet."}
        </p>
        <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <span>Updated {formatDateTime(offer.updated_at)}</span>
          <Link
            href={`/offers/${offer.id}`}
            className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
          >
            Open negotiation <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function OffersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/signin?next=/offers");

  const profile = (await getProfile()) as Profile | null;
  const supabase = createClient();
  const { data: offersData } = await supabase
    .from("offers")
    .select("*")
    .order("updated_at", { ascending: false });

  const offers = (offersData ?? []) as unknown as Offer[];
  const listingIds = Array.from(new Set(offers.map((offer) => offer.listing_id)));
  const peopleIds = Array.from(
    new Set(offers.flatMap((offer) => [offer.investor_id, offer.farmer_id]))
  );

  const listings = new Map<string, ListingRef>();
  const people = new Map<string, PersonRef>();

  if (listingIds.length > 0) {
    const { data } = await supabase
      .from("listings")
      .select("id, title, funding_model")
      .in("id", listingIds);
    (data ?? []).forEach((item) => {
      const listing = item as unknown as ListingRef;
      listings.set(listing.id, listing);
    });
  }

  if (peopleIds.length > 0) {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", peopleIds);
    (data ?? []).forEach((item) => {
      const person = item as unknown as PersonRef;
      people.set(person.id, person);
    });
  }

  const toRow = (offer: Offer, sent: boolean): OfferRow => ({
    ...offer,
    listingTitle: listings.get(offer.listing_id)?.title ?? "Opportunity",
    counterpartyName: sent
      ? people.get(offer.farmer_id)?.full_name ?? "Farmer"
      : people.get(offer.investor_id)?.full_name ?? "Investor",
    counterpartyRole: sent ? "Farmer" : "Investor",
  });

  const sent = offers.filter((offer) => offer.investor_id === user.id).map((offer) => toRow(offer, true));
  const received = offers
    .filter((offer) => offer.farmer_id === user.id)
    .map((offer) => toRow(offer, false));
  const all = offers.map((offer) =>
    toRow(offer, offer.investor_id === user.id)
  );
  const isAdmin = profile?.role === "admin";

  const emptyOffers = (icon: LucideIcon, title: string, description: string) => (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      action={
        <Button asChild>
          <Link href="/listings">Explore opportunities</Link>
        </Button>
      }
    />
  );

  const sentTab = {
    value: "sent",
    label: `Sent offers (${sent.length})`,
    content:
      sent.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sent.map((offer) => <OfferCard key={offer.id} offer={offer} sent />)}
        </div>
      ) : (
        emptyOffers(
          Send,
          "No offers sent yet",
          "When you make an investment offer, you can track its status and messages here."
        )
      ),
  };

  const receivedTab = {
    value: "received",
    label: `Received offers (${received.length})`,
    content:
      received.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {received.map((offer) => <OfferCard key={offer.id} offer={offer} sent={false} />)}
        </div>
      ) : (
        emptyOffers(
          Inbox,
          "No offers received",
          "Investors who are interested in your opportunities will send offers here."
        )
      ),
  };

  const tabs = [
    sentTab,
    receivedTab,
    ...(isAdmin
      ? [
          {
            value: "all",
            label: `All offers (${all.length})`,
            content:
              all.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {all.map((offer) => (
                    <OfferCard
                      key={offer.id}
                      offer={offer}
                      sent={offer.investor_id === user.id}
                    />
                  ))}
                </div>
              ) : (
                emptyOffers(MessageSquare, "No offers yet", "Investors have not sent any offers.")
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Negotiations
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Offers</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Track the terms you proposed, the offers on your opportunities, and every reply in one place.
        </p>
      </div>

      {isAdmin ? (
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/70 px-3 py-1 text-xs font-medium">
          <LayoutGrid className="size-3.5" />
          Admin view — showing all offers
        </p>
      ) : null}

      <div className="mt-8">
        <Tabs tabs={tabs} />
      </div>
    </div>
  );
}
