import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clock3, MapPin } from "lucide-react";
import { Countdown } from "@/components/simulation/countdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { withBotFlag } from "@/lib/bots";
import { fundingLabel, returnLabel } from "@/lib/listing-meta";
import { loadPlatformSettings } from "@/lib/settings";
import { createClient, getProfile, getSessionUser } from "@/lib/supabase/server";
import type { ListingWithFarmer } from "@/lib/types";
import { formatCurrency, formatRuntime, percent } from "@/lib/utils";
import { OfferForm } from "../offer-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Make an offer" };

export default async function OfferPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/listings/${params.id}/offer`)}`);

  const supabase = createClient();
  const { data } = await supabase
    .from("listings")
    .select("*, profiles(id, full_name, avatar_url, city, state, email)")
    .eq("id", params.id)
    .maybeSingle();
  if (!data) notFound();
  const listing = withBotFlag(
    data as unknown as ListingWithFarmer & { profiles: { email?: string | null } | null }
  ) as unknown as ListingWithFarmer;

  const profile = await getProfile();
  if (listing.company_id) redirect(`/listings/${listing.id}`);
  const limits = await loadPlatformSettings(supabase);
  const { data: held } = await supabase
    .from("investments")
    .select("amount")
    .eq("listing_id", listing.id)
    .eq("investor_id", user.id)
    .neq("status", "cancelled");
  const heldByMe = ((held ?? []) as unknown as { amount: number }[]).reduce((sum, row) => sum + Number(row.amount), 0);
  const allowance = Math.max(
    0,
    Math.min(
      Number(listing.amount_requested) - Number(listing.amount_raised),
      limits.max_investor_share_pct >= 100
        ? Number.POSITIVE_INFINITY
        : (Number(listing.amount_requested) * limits.max_investor_share_pct) / 100 - heldByMe
    )
  );
  const progress = percent(listing.amount_raised, listing.amount_requested);
  const open = listing.status === "active";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/listings/${listing.id}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to details
      </Link>

      <Card className="mt-5 bg-white/85 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{listing.category}</Badge>
            <Badge variant="outline">{fundingLabel(listing.funding_model)}</Badge>
          </div>
          <CardTitle className="mt-2 text-xl leading-snug">{listing.title}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" />
              {listing.location ?? "Nigeria"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5" />
              Runs {formatRuntime(listing.duration_minutes)}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{returnLabel(listing)}</span>
            <span className="text-muted-foreground">
              {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)}
            </span>
          </div>
          <Progress value={progress} className="h-2.5" />
          {open && listing.funding_ends_at ? (
            <p className="text-xs font-medium text-emerald-700">
              <Countdown to={listing.funding_ends_at} prefix="Funding window closes in" closedLabel="Window closing" />
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="mt-5">
        {open ? (
          <OfferForm
            listingId={listing.id}
            farmerId={listing.farmer_id}
            status={listing.status}
            userId={user.id}
            fundingModel={listing.funding_model}
            equityOffered={listing.equity_offered}
            fixedGainRate={listing.fixed_gain_rate}
            durationMonths={listing.duration_months}
            durationMinutes={listing.duration_minutes}
            sharePrice={listing.share_price}
            amountRequested={listing.amount_requested}
            amountRaised={listing.amount_raised}
            stakeSold={Number(listing.stake_sold ?? 0)}
            investorLimitPct={limits.max_investor_share_pct}
            allowance={allowance}
            farmerName={listing.profiles?.full_name ?? "the farmer"}
            repayDefaults={{
              bank: profile?.bank_name ?? "",
              account: profile?.bank_account_number ?? "",
              name: profile?.bank_account_name ?? profile?.full_name ?? "",
            }}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">This opportunity is not taking offers</CardTitle>
              <CardDescription>
                The funding window has closed, so the project is running or finished. Browse other opportunities to keep investing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href="/listings">Browse opportunities</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
