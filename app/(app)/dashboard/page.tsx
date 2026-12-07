import { StageBadge } from "@/components/listings/stage-badge";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowRight,
  CircleCheck,
  Clock3,
  Sprout,
  TrendingUp,
  Vote,
  Wallet as WalletIcon,
} from "lucide-react";
import { MobileDashboard, type DashboardInvestment, type DashboardOpportunity } from "@/components/mobile/mobile-dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDate, timeRemaining } from "@/lib/utils";
import type { DisbursementRequest, Investment, Listing, Transaction, Wallet } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const profile = await getProfile();
  if (!profile) return null;

  const supabase = createClient() as unknown as SupabaseClient;
  const isFarmer = profile.role === "farmer";
  const isAdmin = profile.role === "admin";

  const [walletResult, listingsResult, investmentsResult, proposalsResult, transactionsResult] =
    await Promise.all([
      supabase.from("wallets").select("*").eq("user_id", profile.id).maybeSingle(),
      supabase
        .from("listings")
        .select("*")
        .eq("farmer_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("investments")
        .select("*, listings(*)")
        .eq("investor_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("disbursement_requests")
        .select("*")
        .eq("status", "pending")
        .order("voting_ends_at", { ascending: true })
        .limit(5),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const { data: openListings } = await supabase
    .from("listings")
    .select("id, title, category, location, amount_raised, amount_requested, image_urls, funding_model, equity_offered, fixed_gain_rate")
    .eq("status", "active")
    .neq("farmer_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(6);
  const mobileOpportunities: DashboardOpportunity[] = (
    (openListings ?? []) as unknown as {
      id: string;
      title: string;
      category: string;
      location: string | null;
      amount_raised: number;
      amount_requested: number;
      image_urls: string[] | null;
      funding_model: "equity" | "fixed_gain" | "shares";
      equity_offered: number | null;
      fixed_gain_rate: number | null;
    }[]
  ).map((item) => ({
    id: item.id,
    name: item.title,
    category: item.category,
    location: item.location ?? "Nigeria",
    raised: Number(item.amount_raised),
    target: Number(item.amount_requested),
    image: item.image_urls?.[0] ?? null,
    returnLabel:
      item.funding_model === "shares"
        ? "Shares + dividends"
        : item.funding_model === "equity"
          ? `${item.equity_offered ?? 0}% equity`
          : `${item.fixed_gain_rate ?? 0}% loan gain`,
  }));

  const wallet = walletResult.data as unknown as Wallet | null;
  const listings = (listingsResult.data ?? []) as unknown as Listing[];
  const investmentRows = (investmentsResult.data ?? []) as unknown as (Investment & {
    listings: Listing | null;
  })[];
  const investments: Investment[] = investmentRows;
  const proposals = (proposalsResult.data ?? []) as unknown as DisbursementRequest[];
  const transactions = (transactionsResult.data ?? []) as unknown as Transaction[];

  const mobileInvestments: DashboardInvestment[] = investmentRows
    .filter((item) => item.listings !== null)
    .map((item) => ({
      id: item.listings!.id,
      name: item.listings!.title,
      category: item.listings!.category,
      raised: Number(item.listings!.amount_raised ?? 0),
      target: Number(item.listings!.amount_requested ?? 0),
      amount: Number(item.amount ?? 0),
      status: item.status,
    }));

  const balance = Number(wallet?.balance ?? 0);
  const totalInvested = investments.reduce((total, item) => total + Number(item.amount), 0);
  const raised = listings.reduce((total, item) => total + Number(item.amount_raised), 0);

  return (
    <>
      <div className="lg:hidden">
        <MobileDashboard
          balance={balance}
          firstName={profile.full_name.split(" ")[0]}
          investments={mobileInvestments}
          opportunities={mobileOpportunities}
        />
      </div>

      <div className="hidden space-y-8 lg:block">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString("en-NG", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              Welcome back, {profile.full_name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin
                ? "Here is what is happening across Clover."
                : isFarmer
                  ? "Here is how your opportunities are performing."
                  : "Here is how your portfolio is performing."}
            </p>
          </div>
          <Button asChild>
            <Link href={isFarmer ? "/listings/new" : "/listings"}>
              {isFarmer ? "Post an opportunity" : "Explore opportunities"}
              <ArrowRight />
            </Link>
          </Button>
        </div>

        {profile.kyc_status !== "verified" ? (
          <Card className="border-warning/40 bg-warning/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-3">
                <CircleCheck className="mt-0.5 size-5 text-warning" />
                <div>
                  <p className="text-sm font-semibold">
                    {profile.kyc_status === "rejected"
                      ? "Your verification needs attention"
                      : "Complete your verification"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {profile.kyc_rejection_reason ??
                      "Verified accounts can receive disbursements and invest without limits."}
                  </p>
                </div>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/onboarding">Review KYC</Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Wallet balance"
            value={formatCurrency(wallet?.balance ?? 0)}
            hint={isFarmer ? "Available for investment activities" : "Ready to invest"}
            icon={WalletIcon}
          />
          <StatCard
            label={isFarmer ? "Pooled funds" : "Total invested"}
            value={formatCurrency(isFarmer ? wallet?.escrow_balance ?? 0 : totalInvested)}
            hint={
              isFarmer
                ? "Released only after investor approval"
                : `Across ${investments.length} opportunities`
            }
            icon={TrendingUp}
          />
          <StatCard
            label={isFarmer ? "Opportunities" : "Active opportunities"}
            value={String(
              isFarmer
                ? listings.length
                : listingsResult.count ?? investments.length
            )}
            hint={isFarmer ? `${raised > 0 ? formatCurrency(raised) + " raised" : "No funding yet"}` : "Open on Clover"}
            icon={Sprout}
          />
          <StatCard
            label="Open proposals"
            value={String(proposals.length)}
            hint="Awaiting investor votes"
            icon={Vote}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>{isFarmer ? "Your opportunities" : "Your investments"}</CardTitle>
                <CardDescription>
                  {isFarmer ? "Latest listings and their funding progress" : "Recent activity in your portfolio"}
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href={isFarmer ? "/my-listings" : "/investments"}>View all</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {(isFarmer ? listings : investments).length === 0 ? (
                <EmptyState
                  icon={isFarmer ? Sprout : TrendingUp}
                  title={isFarmer ? "No opportunities yet" : "No investments yet"}
                  description={
                    isFarmer
                      ? "Create your first listing to start raising funds from investors."
                      : "Browse verified farms and fund an opportunity you believe in."
                  }
                  action={
                    <Button asChild size="sm">
                      <Link href={isFarmer ? "/listings/new" : "/listings"}>
                        {isFarmer ? "Create listing" : "Browse opportunities"}
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {isFarmer
                    ? listings.map((listing) => (
                        <Link
                          key={listing.id}
                          href={`/listings/${listing.id}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4 transition-colors hover:bg-secondary/40"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{listing.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {formatCurrency(listing.amount_raised)} of{" "}
                              {formatCurrency(listing.amount_requested)} raised
                            </p>
                          </div>
                          <StageBadge listing={listing} />
                        </Link>
                      ))
                    : investments.map((investment) => (
                        <div
                          key={investment.id}
                          className="flex items-center justify-between gap-3 rounded-md border p-4"
                        >
                          <div>
                            <p className="text-sm font-medium">{formatCurrency(investment.amount)}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Invested {formatDate(investment.created_at)}
                            </p>
                          </div>
                          <StatusBadge status={investment.status} />
                        </div>
                      ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent transactions</CardTitle>
              <CardDescription>Your latest wallet activity</CardDescription>
            </CardHeader>
            <CardContent>
              {transactions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No transactions yet.</p>
              ) : (
                <div className="space-y-3">
                  {transactions.map((transaction) => (
                    <div key={transaction.id} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium capitalize">
                          {transaction.type.replace(/_/g, " ")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(transaction.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">{formatCurrency(transaction.amount)}</p>
                        <StatusBadge status={transaction.status} className="mt-1" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {proposals.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Vote className="size-4" /> Proposals needing a decision
              </CardTitle>
              <CardDescription>Decisions are weighted by the amount you invested.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {proposals.map((proposal) => (
                <Link
                  key={proposal.id}
                  href={`/disbursements/${proposal.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4 transition-colors hover:bg-secondary/40"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {formatCurrency(proposal.amount)} disbursement request
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {proposal.purpose.slice(0, 90)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock3 className="size-3" /> {timeRemaining(proposal.voting_ends_at)}
                    </span>
                    <ArrowRight className="size-4" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        ) : null}

      </div>
    </>
  );
}
