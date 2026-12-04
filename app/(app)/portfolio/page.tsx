import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Handshake,
  Sprout,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getProfile } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate, percent } from "@/lib/utils";
import type { Investment, Listing, Offer } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const profile = await getProfile();
  if (!profile) return null;

  if (profile.role === "admin") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio</h1>
        <EmptyState
          icon={BriefcaseBusiness}
          title="Admin view"
          description="Use the admin console to review all listings, investments and offers."
          action={
            <Button asChild>
              <Link href="/admin">Open admin console</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const supabase = createClient() as unknown as SupabaseClient;
  const isFarmer = profile.role === "farmer";

  const [listingsResult, investmentsResult, offersResult] = await Promise.all([
    isFarmer
      ? supabase.from("listings").select("*").eq("farmer_id", profile.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Listing[] }),
    !isFarmer
      ? supabase.from("investments").select("*").eq("investor_id", profile.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Investment[] }),
    supabase
      .from("offers")
      .select("*")
      .eq(isFarmer ? "farmer_id" : "investor_id", profile.id)
      .order("created_at", { ascending: false }),
  ]);

  const listings = (listingsResult.data ?? []) as unknown as Listing[];
  const investments = (investmentsResult.data ?? []) as unknown as Investment[];
  const offers = (offersResult.data ?? []) as unknown as Offer[];

  const listingIds = [...new Set([...listings.map((l) => l.id), ...investments.map((i) => i.listing_id)])];
  const { data: joinedListings } = listingIds.length
    ? await supabase.from("listings").select("*").in("id", listingIds)
    : { data: [] as Listing[] };
  const listingMap = new Map(((joinedListings ?? []) as unknown as Listing[]).map((l) => [l.id, l]));

  const investedTotal = investments.reduce((sum, item) => sum + Number(item.amount), 0);
  const raisedTotal = listings.reduce((sum, item) => sum + Number(item.amount_raised), 0);
  const liveOffers = offers.filter((offer) => ["pending", "countered"].includes(offer.status)).length;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Your portfolio</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          {isFarmer ? "Your opportunities" : "Your investments"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isFarmer
            ? "See who invested, how much they committed, and manage incoming offers."
            : "Track every opportunity you funded and the offers you have sent."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={isFarmer ? "Total raised" : "Total invested"}
          value={formatCurrency(isFarmer ? raisedTotal : investedTotal)}
          hint={isFarmer ? `${listings.length} opportunities` : `${investments.length} investments`}
          icon={TrendingUp}
        />
        <StatCard
          label="Open offers"
          value={String(liveOffers)}
          hint="Awaiting a decision"
          icon={Handshake}
        />
        <StatCard
          label={isFarmer ? "Investors" : "Opportunities"}
          value={String(isFarmer ? new Set(investments.filter((i) => listings.some((l) => l.id === i.listing_id)).map((i) => i.investor_id)).size : listingIds.length)}
          hint={isFarmer ? "Across your listings" : "You have engaged with"}
          icon={Users}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{isFarmer ? "Listings and investors" : "Funded opportunities"}</CardTitle>
            <CardDescription>
              {isFarmer
                ? "Open a listing to see each investor and their amount."
                : "Open an opportunity to review the terms you agreed."}
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={isFarmer ? "/listings/new" : "/listings"}>
              {isFarmer ? "New opportunity" : "Find opportunities"}
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {(isFarmer ? listings : investments).length === 0 ? (
            <EmptyState
              icon={isFarmer ? Sprout : TrendingUp}
              title={isFarmer ? "No opportunities yet" : "No investments yet"}
              description={
                isFarmer
                  ? "Post your first opportunity to start receiving offers."
                  : "Browse the home page and send an offer with your own terms."
              }
            />
          ) : (
            <div className="space-y-3">
              {isFarmer
                ? listings.map((listing) => (
                    <Link
                      key={listing.id}
                      href={`/listings/${listing.id}`}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-white/70 p-4 transition-colors hover:bg-white"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{listing.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)} raised · {formatDate(listing.created_at)}
                        </p>
                        <Progress
                          value={percent(Number(listing.amount_raised), Number(listing.amount_requested))}
                          className="mt-3 max-w-sm"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={listing.status} />
                        <ArrowUpRight className="size-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))
                : investments.map((investment) => {
                    const listing = listingMap.get(investment.listing_id);
                    return (
                      <Link
                        key={investment.id}
                        href={`/listings/${investment.listing_id}`}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-white/70 p-4 transition-colors hover:bg-white"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{listing?.title ?? "Opportunity"}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatCurrency(investment.amount)} invested on {formatDate(investment.created_at)}
                          </p>
                          {listing ? (
                            <Progress
                              value={percent(Number(listing.amount_raised), Number(listing.amount_requested))}
                              className="mt-3 max-w-sm"
                            />
                          ) : null}
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant="secondary">{listing?.category ?? "Agro"}</Badge>
                          <StatusBadge status={investment.status} />
                          <ArrowUpRight className="size-4 text-muted-foreground" />
                        </div>
                      </Link>
                    );
                  })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Handshake className="size-4" /> Offers
          </CardTitle>
          <CardDescription>
            {isFarmer
              ? "Investors can change your terms. Accept, adjust or reject each offer."
              : "Your offers and the farmer's responses."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {offers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No offers yet.</p>
          ) : (
            <div className="space-y-3">
              {offers.map((offer) => (
                <Link
                  key={offer.id}
                  href={`/offers/${offer.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white/70 p-4 transition-colors hover:bg-white"
                >
                  <div>
                    <p className="font-medium">{formatCurrency(offer.amount)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {listingMap.get(offer.listing_id)?.title ?? "Opportunity"} · {formatDate(offer.updated_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={offer.status} />
                    <ArrowUpRight className="size-4 text-muted-foreground" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
