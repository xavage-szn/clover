import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  MapPin,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { getDemoListing } from "@/lib/mock/explore-listings";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import type { ListingWithFarmer } from "@/lib/types";
import { formatCurrency, formatDate, percent } from "@/lib/utils";
import { BotBadge } from "@/components/offers/bot-watcher";
import { withBotFlag } from "@/lib/bots";
import { OfferForm } from "./offer-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Opportunity details",
};

function returnLabel(listing: ListingWithFarmer) {
  if (listing.funding_model === "equity") {
    return listing.equity_offered ? `${listing.equity_offered}% equity` : "Equity stake";
  }
  return listing.fixed_gain_rate ? `${listing.fixed_gain_rate}% fixed gain` : "Fixed gain";
}

type InvestorRow = {
  id: string;
  investor_id: string;
  amount: number;
  created_at: string;
  profiles: { id: string; full_name: string } | null;
};

export default async function ListingDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data } = await supabase
    .from("listings")
    .select("*, profiles(id, full_name, avatar_url, city, state, email)")
    .eq("id", params.id)
    .maybeSingle();

  let listing = (data ? withBotFlag(data as unknown as ListingWithFarmer & { profiles: { email?: string | null } | null }) : null) as unknown as ListingWithFarmer | null;
  let investors: InvestorRow[] = [];
  // Demo opportunities that are not in the database yet still open as display-only pages.
  const demo = listing ? null : getDemoListing(params.id);
  if (!listing) listing = demo;
  if (!listing) notFound();

  if (data) {
    const { data: investmentsData } = await supabase
      .from("investments")
      .select("id, investor_id, amount, created_at, profiles(id, full_name)")
      .eq("listing_id", listing.id)
      .order("created_at", { ascending: false });
    investors = (investmentsData ?? []) as unknown as InvestorRow[];
  }

  const user = await getSessionUser();
  const progress = percent(listing.amount_raised, listing.amount_requested);
  const farmerLocation = [listing.profiles?.city, listing.profiles?.state]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/listings"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to opportunities
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{listing.category}</Badge>
              <Badge variant={listing.funding_model === "equity" ? "outline" : "default"}>
                {listing.funding_model === "equity" ? "Equity" : "Fixed gain"}
              </Badge>
              <StatusBadge status={listing.status} />
            </div>
            <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {listing.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" />
                {listing.location ?? farmerLocation ?? "Nigeria"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="size-4" />
                {listing.duration_months} months
              </span>
              {listing.target_date ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" />
                  Target {formatDate(listing.target_date)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Requested</p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight">
                {formatCurrency(listing.amount_requested, { compact: true })}
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Raised</p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight">
                {formatCurrency(listing.amount_raised, { compact: true })}
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Expected return</p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight">{returnLabel(listing)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Funded</p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight">{progress}%</p>
            </div>
          </div>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Funding progress</span>
                <span className="text-muted-foreground">
                  {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)}
                </span>
              </div>
              <Progress value={progress} className="mt-3 h-2.5" />
              <p className="mt-2 text-xs text-muted-foreground">
                {Math.max(0, listing.amount_requested - listing.amount_raised) > 0
                  ? `${formatCurrency(Math.max(0, listing.amount_requested - listing.amount_raised))} still needed`
                  : "Funding target reached"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">About this opportunity</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                {listing.description}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">The farmer</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <Avatar
                name={listing.profiles?.full_name}
                src={listing.profiles?.avatar_url}
                className="size-11"
              />
              <div className="min-w-0">
                <p className="font-medium">
                  {listing.profiles?.full_name ?? "Clover farmer"}
                  {listing.profiles?.is_bot ? <BotBadge /> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {farmerLocation || "Nigeria"} · On Clover since {formatDate(listing.created_at)}
                </p>
              </div>
              {listing.profiles ? (
                <Badge variant="success" className="ml-auto gap-1">
                  <ShieldCheck className="size-3" />
                  Verified profile
                </Badge>
              ) : null}
            </CardContent>
          </Card>

          <Card className="bg-white/85 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4" />
                Investors
              </CardTitle>
              <CardDescription>
                {investors.length > 0
                  ? `${investors.length} ${investors.length === 1 ? "investor" : "investors"} backing this opportunity`
                  : "No investors have committed yet"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {investors.length > 0 ? (
                investors.map((investor) => {
                  const name = investor.profiles?.full_name ?? "Investor";
                  return (
                    <div
                      key={investor.id}
                      className="flex items-center justify-between gap-3 border-b border-black/5 pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={name} className="size-9" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{name}</p>
                          <p className="text-xs text-muted-foreground">
                            Invested {formatDate(investor.created_at)}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatCurrency(investor.amount)}
                      </p>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground">
                  Be the first to back this opportunity with an offer.
                </p>
              )}
            </CardContent>
          </Card>

          <Separator />

        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          {demo ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Demo opportunity</CardTitle>
                <CardDescription>
                  This is an illustrative listing used to show how the marketplace looks. It cannot
                  receive offers.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className="w-full">
                  <Link href="/listings">Browse live opportunities</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <OfferForm
              listingId={listing.id}
              farmerId={listing.farmer_id}
              status={listing.status}
              userId={user?.id ?? null}
              fundingModel={listing.funding_model}
              equityOffered={listing.equity_offered}
              fixedGainRate={listing.fixed_gain_rate}
              durationMonths={listing.duration_months}
              amountRequested={listing.amount_requested}
              farmerName={listing.profiles?.full_name ?? "the farmer"}
            />
          )}
          <div className="mt-4 rounded-lg border bg-secondary/30 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
              {listing.funding_model === "equity" ? <Sprout className="size-3.5" /> : <TrendingUp className="size-3.5" />}
              How funds are protected
            </p>
            Investments are held in the farmer&apos;s escrow wallet and only released through a
            disbursement proposal that investors vote on.
          </div>
        </aside>
      </div>
    </div>
  );
}
