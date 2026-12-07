import { VerifiedBadge } from "@/components/ui/verified-badge";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, Building2, CandlestickChart, CheckCircle2, Clock3, FileText, Info, Landmark, MapPin, MessageCircle, Scale, ShieldCheck, Star, Users, Vote } from "lucide-react";
import { BotBadge } from "@/components/offers/bot-watcher";
import { FeatureIcons, type Feature } from "@/components/listings/feature-icons";
import { FlipClock } from "@/components/listings/flip-clock";
import { MetricStrip, type Metric } from "@/components/listings/metric-strip";
import { StageBadge } from "@/components/listings/stage-badge";
import { StageTimeline } from "@/components/listings/stage-timeline";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { BuyOffering } from "@/components/trade/buy-offering";
import { findConversation, loadInvestors, loadListing, loadReviews } from "@/lib/listing-data";
import { projectStage, STAGE_LABEL } from "@/lib/lifecycle";
import { fundingLabel, isRunning, returnLabel } from "@/lib/listing-meta";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { formatCurrency, formatRuntime, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Opportunity details" };

export default async function ListingDetailPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing) notFound();

  const user = await getSessionUser();
  const [investors, reviews, conversation] = await Promise.all([
    loadInvestors(listing.id),
    loadReviews(listing.id),
    findConversation(listing.id, user),
  ]);

  const base = `/listings/${listing.id}`;
  const isLoan = listing.funding_model === "fixed_gain";
  const isCompanyShares = listing.funding_model === "shares" && Boolean(listing.company_id);

  // Company shares link to the company's trade page.
  const supabase = createClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data: companyRow } = isCompanyShares
    ? await supabase.from("companies").select("ticker, name, price, status, verified").eq("id", listing.company_id).maybeSingle()
    : { data: null };
  const company = companyRow as { ticker: string; name: string; price: number; status: string; verified: boolean } | null;

  // The latest contract this person holds on this opportunity.
  const { data: contractRow } = user
    ? await supabase
        .from("contracts")
        .select("id")
        .eq("listing_id", listing.id)
        .or(`investor_id.eq.${user.id},counterparty_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const contractId = (contractRow as { id: string } | null)?.id ?? null;
  const unitsLeft = Math.max(0, Math.floor((Number(listing.amount_requested) - Number(listing.amount_raised)) / Math.max(Number(listing.share_price), 1)));
  const running = isRunning(listing.status);
  const matured = listing.status === "matured";
  const isOwner = user?.id === listing.farmer_id;
  const isEquity = listing.funding_model === "equity";
  const stakeOffered = Number(listing.equity_offered ?? 0);
  const stakeSold = Number(listing.stake_sold ?? 0);

  // The clock under the numbers: what is the next thing that happens to this project?
  const stage = projectStage(listing);
  const showStages = !isCompanyShares && !isLoan && stage !== "closed";
  const clock = isCompanyShares
    ? null
    : listing.status === "active" && listing.funding_ends_at
      ? { to: listing.funding_ends_at, mode: "down" as const, label: "Funding window closes in" }
      : listing.status === "in_progress" && stage === "settlement" && listing.settlement_ends_at
        ? { to: listing.settlement_ends_at, mode: "down" as const, label: "Settlement closes in" }
        : listing.status === "in_progress" && listing.matures_at
          ? { to: listing.matures_at, mode: "down" as const, label: "Project matures in" }
          : matured
            ? { to: listing.settled_at ?? listing.matures_at, mode: "up" as const, label: "Settled" }
            : null;

  const metrics: Metric[] = [
    { label: "Requested", value: formatCurrency(listing.amount_requested, { compact: true }) },
    { label: "Raised", value: formatCurrency(listing.amount_raised, { compact: true }) },
    { label: "Funded", value: `${percent(listing.amount_raised, listing.amount_requested)}%` },
    { label: "Return", value: returnLabel(listing) },
    { label: "Runs", value: formatRuntime(listing.duration_minutes) },
    { label: "Investors", value: String(investors.length) },
  ];
  if (isEquity && stakeOffered > 0) {
    metrics.push({ label: "Stake sold", value: `${stakeSold.toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`, sub: `of ${stakeOffered}%` });
  }
  if (listing.funding_model === "shares") {
    metrics.push({ label: "Share price", value: formatCurrency(listing.share_price) });
  }
  if (isCompanyShares) {
    metrics.length = 0;
    metrics.push(
      { label: "Share price", value: formatCurrency(listing.share_price) },
      { label: "Shares left", value: unitsLeft.toLocaleString("en-NG") },
      { label: "Sold", value: `${percent(listing.amount_raised, listing.amount_requested)}%` },
      { label: "Raised", value: formatCurrency(listing.amount_raised, { compact: true }) }
    );
  }
  if (isLoan) {
    const loanIdx = metrics.findIndex((metric) => metric.label === "Return");
    if (loanIdx >= 0) metrics[loanIdx] = { label: "Asking rate", value: `${listing.fixed_gain_rate ?? 0}%` };
  }
  if (running) {
    metrics.push({ label: "Pool value", value: formatCurrency(listing.pool_value, { compact: true }) });
  }

  const features: Feature[] = isCompanyShares
    ? [
        { href: company ? `/trade/${company.ticker}` : "/trade", label: "Trade", icon: CandlestickChart },
        { href: company ? `/trade/${company.ticker}` : "/trade", label: "Company", icon: Building2 },
        { href: `${base}/reviews`, label: "Reviews", icon: Star, badge: reviews.average !== null ? reviews.average.toFixed(1) : null },
        { href: `${base}/about`, label: "About", icon: Info },
      ]
    : [
        {
          href: conversation.hasConversation ? conversation.href : isOwner ? "/messages" : `${base}/offer`,
          label: "Messenger",
          icon: MessageCircle,
          badge: conversation.unread > 0 ? (conversation.unread > 9 ? "9+" : conversation.unread) : null,
        },
        ...(isLoan ? [{ href: `${base}/loan`, label: "Loan", icon: Landmark, highlight: true } as Feature] : []),
        { href: `${base}/investors`, label: isLoan ? "Lenders" : "Investors", icon: Users, badge: investors.length > 0 ? investors.length : null },
        { href: `${base}/analytics`, label: "Analytics", icon: BarChart3 },
        {
          href: `${base}/reviews`,
          label: "Reviews",
          icon: Star,
          badge: reviews.average !== null ? reviews.average.toFixed(1) : null,
        },
        { href: `${base}/about`, label: "About", icon: Info },
      ];
  if (running && !isLoan) features.push({ href: "/disbursements", label: "Funding", icon: Vote });
  if (contractId) features.push({ href: `/contracts/${contractId}`, label: "Contract", icon: FileText });
  // Investors can raise a dispute about a project at any stage.
  if (user && !isOwner) features.push({ href: `/disputes/new?listing=${listing.id}`, label: "Dispute", icon: Scale });

  const farmerPlace = [listing.profiles?.city, listing.profiles?.state].filter(Boolean).join(", ");

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <div className="space-y-6">
        <header>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{listing.category}</Badge>
            <Badge variant="outline">{fundingLabel(listing.funding_model, listing.company_id)}</Badge>
            <StageBadge listing={listing} />
          </div>
          <h1 className="mt-3 text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{listing.title}
            {company?.verified ? <VerifiedBadge label className="ml-2 text-base" /> : null}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" />
              {listing.location ?? (farmerPlace || "Nigeria")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-4" />
              Runs {formatRuntime(listing.duration_minutes)}
            </span>
          </p>
        </header>

        {showStages ? <StageTimeline stage={stage} /> : null}

        <MetricStrip metrics={metrics} />

        {clock && clock.to ? (
          <section className="space-y-4 py-2">
            <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">{clock.label}</p>
            <FlipClock
              mode="seconds"
              seconds={Math.max(
                0,
                Math.floor(
                  (clock.mode === "down" ? new Date(clock.to).getTime() - Date.now() : Date.now() - new Date(clock.to).getTime()) / 1000
                )
              )}
              countUp={clock.mode === "up"}
              accentColor="#002b0e"
              theme="dark"
              size={2}
            />
          </section>
        ) : null}

        <FeatureIcons features={features} />

        <Link
          href={`${base}/about`}
          className="flex items-center gap-3 rounded-2xl border border-black/5 bg-white/85 p-3 shadow-sm transition-colors hover:bg-white"
        >
          <Avatar name={listing.profiles?.full_name} src={listing.profiles?.avatar_url} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {listing.profiles?.full_name ?? "Clover farmer"}
              {listing.profiles?.is_bot ? <BotBadge /> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">{farmerPlace || "Nigeria"} · The farmer</p>
          </div>
          {listing.profiles ? (
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="size-3" />
              Verified
            </Badge>
          ) : null}
        </Link>

        {isCompanyShares ? (
          <Card className="bg-white/90 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-base">Buy {company?.ticker ?? "company"} shares</CardTitle>
              <CardDescription>
                {listing.status === "active"
                  ? `${company?.name ?? "This company"} is selling shares at ${formatCurrency(listing.share_price)} each. Hold them to earn dividends, or trade them on the trade page.`
                  : "This share offering is closed. You can still buy and sell on the trade page."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {listing.status === "active" ? (
                <BuyOffering
                  listingId={listing.id}
                  ticker={company?.ticker ?? ""}
                  price={Number(listing.share_price)}
                  unitsLeft={unitsLeft}
                  disabled={!user || isOwner}
                  disabledReason={!user ? "Sign in to buy shares." : isOwner ? "You cannot buy shares in your own offering." : undefined}
                />
              ) : null}
              {company ? (
                <Button asChild variant="outline" className="w-full bg-white">
                  <Link href={`/trade/${company.ticker}`}>Open the {company.ticker} trade page</Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
        <Card className="bg-white/90 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-base">
              {listing.status === "active" ? isLoan ? "Want to lend?" : "Ready to invest?" : matured ? "This project has matured" : "Not taking offers"}
            </CardTitle>
            <CardDescription>
              {listing.status === "active"
                ? "Choose your amount and terms on the offer page. You can negotiate with the farmer in Messenger."
                : matured
                  ? "Investors have been paid out. Browse other opportunities to keep investing."
                  : "The funding window has closed. The project is running and no longer takes offers."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {listing.status === "active" && !isOwner ? (
              <Button asChild size="lg" className="w-full">
                <Link href={`${base}/offer`}>Make an offer</Link>
              </Button>
            ) : (
              <Button asChild variant="outline" className="w-full bg-white">
                <Link href="/listings">Browse opportunities</Link>
              </Button>
            )}
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  );
}
