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
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { Countdown } from "@/components/simulation/countdown";
import type { DisbursementRequest, Investment, ListingWithFarmer, PoolEvent } from "@/lib/types";
import { formatCurrency, formatDate, formatRuntime, percent } from "@/lib/utils";
import { BotBadge } from "@/components/offers/bot-watcher";
import { ReviewPanel, type ReviewRow } from "@/components/reviews/review-panel";
import { ProjectDashboard, type RequestWithTally } from "@/components/simulation/project-dashboard";
import { isBotEmail, withBotFlag } from "@/lib/bots";
import { fundingLabel, isRunning, returnLabel } from "@/lib/listing-meta";
import { loadPlatformSettings } from "@/lib/settings";
import { OfferForm } from "./offer-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Opportunity details",
};

type InvestorRow = {
  id: string;
  investor_id: string;
  amount: number;
  units: number;
  unit_price: number | null;
  stake_pct: number | null;
  is_bot?: boolean;
  dividends_received: number;
  settled_amount: number | null;
  status: Investment["status"];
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

  const listing = (data ? withBotFlag(data as unknown as ListingWithFarmer & { profiles: { email?: string | null } | null }) : null) as unknown as ListingWithFarmer | null;
  let investors: InvestorRow[] = [];
  let events: PoolEvent[] = [];
  let requests: RequestWithTally[] = [];
  let reviewRows: ReviewRow[] = [];
  if (!listing) notFound();

  if (data) {
    // Names come from the server, so everyone sees who invested what, whatever the profile privacy rules say.
    const adminDb = createAdminClient() as unknown as SupabaseClient;
    const { data: investmentsData } = await adminDb
      .from("investments")
      .select("id, investor_id, amount, units, unit_price, stake_pct, dividends_received, settled_amount, status, created_at, profiles(id, full_name, email)")
      .eq("listing_id", listing.id)
      .order("created_at", { ascending: false });
    investors = ((investmentsData ?? []) as unknown as (Omit<InvestorRow, "profiles"> & {
      profiles: { id: string; full_name: string; email: string | null } | null;
    })[])
      .filter((row) => row.status !== "cancelled")
      .map((row) => ({
        ...row,
        is_bot: isBotEmail(row.profiles?.email),
        profiles: row.profiles ? { id: row.profiles.id, full_name: row.profiles.full_name } : null,
      }));

    if (isRunning(listing.status)) {
      const [eventsResult, requestsResult] = await Promise.all([
        supabase.from("pool_events").select("*").eq("listing_id", listing.id).order("created_at", { ascending: true }).limit(200),
        supabase.from("disbursement_requests").select("*").eq("listing_id", listing.id).order("created_at", { ascending: false }).limit(10),
      ]);
      events = (eventsResult.data ?? []) as unknown as PoolEvent[];
      const rawRequests = (requestsResult.data ?? []) as unknown as DisbursementRequest[];
      const ids = rawRequests.map((request) => request.id);
      const { data: votes } = ids.length
        ? await supabase.from("disbursement_votes").select("request_id, vote").in("request_id", ids)
        : { data: [] };
      const tally = new Map<string, { approve: number; reject: number }>();
      for (const row of (votes ?? []) as unknown as { request_id: string; vote: string }[]) {
        const entry = tally.get(row.request_id) ?? { approve: 0, reject: 0 };
        if (row.vote === "approve") entry.approve += 1;
        else entry.reject += 1;
        tally.set(row.request_id, entry);
      }
      requests = rawRequests.map((request) => ({ ...request, ...(tally.get(request.id) ?? { approve: 0, reject: 0 }) }));
    }
  }

  const user = await getSessionUser();
  if (data) {
    const { data: reviewData } = await supabase
      .from("reviews")
      .select("id, reviewer_id, reviewer_role, phase, rating, comment, created_at, profiles:reviewer_id(full_name)")
      .eq("listing_id", listing.id)
      .order("created_at", { ascending: false })
      .limit(30);
    reviewRows = ((reviewData ?? []) as unknown as (Omit<ReviewRow, "reviewer_name"> & {
      reviewer_id: string;
      profiles: { full_name: string } | null;
    })[]).map((row) => ({
      id: row.id,
      reviewer_name: row.profiles?.full_name ?? (row.reviewer_role === "farmer" ? "The farmer" : "An investor"),
      reviewer_role: row.reviewer_role,
      phase: row.phase,
      rating: row.rating,
      comment: row.comment,
      created_at: row.created_at,
      reviewer_id: row.reviewer_id,
    })) as ReviewRow[];
  }
  const holding = (user ? investors.find((row) => row.investor_id === user.id) ?? null : null) as unknown as Investment | null;
  const limits = await loadPlatformSettings(supabase);
  const heldByMe = holding ? Number(holding.amount) : 0;
  const allowance = Math.max(
    0,
    Math.min(
      Number(listing.amount_requested) - Number(listing.amount_raised),
      limits.max_investor_share_pct >= 100
        ? Number.POSITIVE_INFINITY
        : (Number(listing.amount_requested) * limits.max_investor_share_pct) / 100 - heldByMe
    )
  );
  const isEquity = listing.funding_model === "equity";
  const stakeOffered = Number(listing.equity_offered ?? 0);
  const stakeSold = Number(listing.stake_sold ?? 0);
  const stakeLeft = Math.max(0, stakeOffered - stakeSold);
  const running = isRunning(listing.status);
  const isOwner = user?.id === listing.farmer_id;
  const reviewPhase: "during" | "after" | null =
    listing.status === "matured" ? "after" : ["active", "in_progress", "funded"].includes(listing.status) ? "during" : null;
  const holdsInvestment = Boolean(user && investors.some((row) => row.investor_id === user.id));
  const canReview = reviewPhase !== null && (isOwner || holdsInvestment);
  const myReview = user
    ? ((reviewRows as unknown as (ReviewRow & { reviewer_id: string })[]).find(
        (row) => row.reviewer_id === user.id && row.phase === reviewPhase
      ) ?? null)
    : null;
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
              <Badge variant={listing.funding_model === "fixed_gain" ? "default" : "outline"}>
                {fundingLabel(listing.funding_model)}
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
                Runs {formatRuntime(listing.duration_minutes)}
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
              {listing.status === "active" && listing.funding_ends_at ? (
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  <Countdown to={listing.funding_ends_at} prefix="Funding window closes in" closedLabel="Window closing" />
                </p>
              ) : null}
              {listing.status === "in_progress" && Number(listing.amount_raised) < Number(listing.amount_requested) ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  The funding window closed with {formatCurrency(listing.amount_raised)} raised, so the project started with what was funded.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {isEquity && stakeOffered > 0 ? (
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">Stake sold</span>
                  <span className="text-muted-foreground">
                    {stakeSold.toLocaleString("en-NG", { maximumFractionDigits: 2 })}% of {stakeOffered}% on offer
                  </span>
                </div>
                <Progress value={percent(stakeSold, stakeOffered)} className="mt-3 h-2.5" />
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {stakeLeft > 0.0005
                    ? `${stakeLeft.toLocaleString("en-NG", { maximumFractionDigits: 2 })}% is still for sale. `
                    : "All of the stake is sold. "}
                  At completion each investor receives their money back plus their stake percentage of it. For example, ₦50,000 for a 30% stake pays ₦65,000.
                </p>
              </CardContent>
            </Card>
          ) : null}

          {running ? (
            <ProjectDashboard
              listing={listing}
              events={events}
              holding={holding}
              requests={requests}
              eligibleVoters={investors.length}
              isFarmer={user?.id === listing.farmer_id}
            />
          ) : null}

          {(
            <ReviewPanel
              listingId={listing.id}
              canReview={canReview}
              phase={reviewPhase}
              mine={myReview ? { rating: myReview.rating, comment: myReview.comment } : null}
              reviews={reviewRows}
              blockedReason={
                canReview
                  ? null
                  : reviewPhase === null
                    ? "This project is not open for reviews right now."
                    : user
                      ? "Invest in this project to review it. You can review while you are invested and again after it matures."
                      : null
              }
            />
          )}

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
                          <p className="truncate text-sm font-medium">
                            {name}
                            {investor.is_bot ? <BotBadge /> : null}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Invested {formatDate(investor.created_at)}
                            {isEquity && investor.stake_pct !== null
                              ? ` · ${Number(investor.stake_pct).toLocaleString("en-NG", { maximumFractionDigits: 2 })}% stake`
                              : listing.funding_model === "shares" && Number(investor.units) > 0
                                ? ` · ${Number(investor.units).toLocaleString("en-NG")} shares`
                                : ""}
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
          {running ? (
            <Card className="border-emerald-200 bg-emerald-50/60">
              <CardHeader>
                <CardTitle className="text-base">
                  {listing.status === "matured" ? "Project matured" : "Funding closed"}
                </CardTitle>
                <CardDescription>
                  {listing.status === "matured"
                    ? "This project has been settled. Browse other opportunities to keep investing."
                    : "The raise is over and the project is running. It no longer takes offers. Investors vote on how the funds are used."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {holding ? (
                  <Button asChild className="w-full">
                    <Link href="/disbursements">Go to voting</Link>
                  </Button>
                ) : null}
                <Button asChild variant="outline" className="w-full bg-white">
                  <Link href="/listings">Browse other opportunities</Link>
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
              durationMinutes={listing.duration_minutes}
              sharePrice={listing.share_price}
              amountRequested={listing.amount_requested}
              amountRaised={listing.amount_raised}
              stakeSold={stakeSold}
              investorLimitPct={limits.max_investor_share_pct}
              allowance={allowance}
              farmerName={listing.profiles?.full_name ?? "the farmer"}
            />
          )}
          <div className="mt-4 rounded-lg border bg-secondary/30 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
              {listing.funding_model === "fixed_gain" ? <TrendingUp className="size-3.5" /> : <Sprout className="size-3.5" />}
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
