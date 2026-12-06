import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  CheckCircle2,
  Handshake,
  ReceiptText,
  Sprout,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { BalanceCard } from "@/components/portfolio/balance-card";
import { VirtualCard } from "@/components/portfolio/virtual-card";
import { holdingValue, profitLoss, signed } from "@/lib/simulation/valuation";
import { PortfolioAnalytics } from "@/components/portfolio/portfolio-analytics";
import { StatusBadge } from "@/components/ui/status-badge";
import { getCardDetails } from "@/lib/card";
import { settleDeposit } from "@/lib/deposits";
import { getProfile } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { cn, formatCurrency, formatDate, formatDateTime, percent } from "@/lib/utils";
import type { Investment, Listing, Offer, Transaction, TransactionType, Wallet } from "@/lib/types";

const typeLabels: Record<TransactionType, string> = {
  deposit: "Wallet deposit",
  investment: "Investment",
  investment_return: "Investment return",
  disbursement: "Approved funds released",
  refund: "Refund",
};
// A disbursement is only ever recorded for the farmer receiving the approved funds.
const creditTypes: TransactionType[] = ["deposit", "investment_return", "refund", "disbursement"];

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Portfolio",
  description: "Manage your money: balance, investments, escrow and analytics.",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams?: { deposit?: string | string[]; reason?: string | string[] };
}) {
  const profile = await getProfile();
  if (!profile) return null;

  const openDeposit = Array.isArray(searchParams?.deposit) ? searchParams?.deposit[0] : searchParams?.deposit;
  if (openDeposit === "open") redirect("/portfolio/deposit");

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

  // A payment Paystack confirmed after the return page ran (or while it failed) is picked up here,
  // so a paid deposit never stays stuck as pending.
  const { data: pendingDeposits } = await supabase
    .from("transactions")
    .select("reference")
    .eq("user_id", profile.id)
    .eq("type", "deposit")
    .eq("status", "pending")
    .not("reference", "like", "CR-%")
    .order("created_at", { ascending: false })
    .limit(3);
  const pendingReferences = ((pendingDeposits ?? []) as { reference: string }[]).map((row) => row.reference);
  const settled = await Promise.all(pendingReferences.map((reference) => settleDeposit(reference)));
  const recovered = settled.some((result) => result.ok);

  const [listingsResult, investmentsResult, offersResult, walletResult, transactionsResult] = await Promise.all([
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
    supabase.from("wallets").select("*").eq("user_id", profile.id).maybeSingle(),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(40),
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

  const wallet = (walletResult.data ?? null) as Wallet | null;
  const available = Number(wallet?.balance ?? 0);
  const escrow = Number(wallet?.escrow_balance ?? 0);
  const negotiating = Number(wallet?.mediation_balance ?? 0);
  const totalBalance = available + escrow;
  const activeInvestedTotal = investments
    .filter((item) => item.status === "active")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const categoryTotals = new Map<string, number>();
  if (isFarmer) {
    for (const listing of listings) {
      categoryTotals.set(listing.category, (categoryTotals.get(listing.category) ?? 0) + Number(listing.amount_raised));
    }
  } else {
    for (const investment of investments) {
      const category = listingMap.get(investment.listing_id)?.category ?? "Other";
      categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + Number(investment.amount));
    }
  }

  const offerCounts = {
    pending: offers.filter((offer) => offer.status === "pending").length,
    countered: offers.filter((offer) => offer.status === "countered").length,
    accepted: offers.filter((offer) => offer.status === "accepted").length,
    rejected: offers.filter((offer) => offer.status === "rejected").length,
  };

  // Deposit credits create an internal ledger row; the pending row already shows the same payment.
  const transactions = ((transactionsResult.data ?? []) as unknown as Transaction[])
    .filter((transaction) => !transaction.reference.startsWith("CR-"))
    .slice(0, 8);

  const card = getCardDetails(profile.id, profile.created_at);

  const rawDeposit = searchParams?.deposit;
  const depositStatus = recovered
    ? "success"
    : Array.isArray(rawDeposit)
      ? rawDeposit[0]
      : rawDeposit;
  const rawReason = searchParams?.reason;
  const failureReason = (Array.isArray(rawReason) ? rawReason[0] : rawReason)?.slice(0, 160);

  return (
    <div className="space-y-8">
      <div className="text-left max-lg:hidden">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Your portfolio</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Manage your money</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your balance, deposits, escrow and every investment in one place.
        </p>
      </div>

      {depositStatus === "success" ? (
        <div role="status" className="flex items-start gap-3 border-l-2 border-emerald-500 py-1 pl-4 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-medium">Deposit successful</p>
            <p className="mt-0.5 text-emerald-700">Your payment has been confirmed and your balance is updated.</p>
          </div>
        </div>
      ) : null}
      {depositStatus === "failed" ? (
        <div role="alert" className="flex items-start gap-3 border-l-2 border-red-500 py-1 pl-4 text-sm text-red-800">
          <XCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div>
            <p className="font-medium">Deposit could not be confirmed</p>
            <p className="mt-0.5 text-red-700">
              {failureReason ? `${failureReason} ` : ""}If you completed the payment, it may still be processing.
              Reopen this page in a few minutes and it will be checked again.
            </p>
          </div>
        </div>
      ) : null}

      {/* On phones the card stays pinned under the top bar while the rest of the page scrolls beneath it */}
      <div className="header-blend relative z-20 -mx-4 px-4 pb-3 pt-1 max-lg:sticky max-lg:top-[calc(4rem+env(safe-area-inset-top))] lg:mx-auto lg:max-w-xl lg:px-0">
        <VirtualCard holder={profile.full_name} last4={card.last4} expiry={card.expiry} balance={available} />
      </div>

      <BalanceCard
        total={totalBalance}
        available={available}
        invested={isFarmer ? raisedTotal : activeInvestedTotal}
        investedLabel={isFarmer ? "Raised across your opportunities" : "Invested"}
        escrow={escrow}
      />

      <section aria-label="Analytics" className="border-t border-black/10 pt-8">
        <h2 className="text-lg font-semibold tracking-tight">Analytics</h2>
        <p className="mb-7 mt-1 text-sm text-muted-foreground">How your money is split and working.</p>
        <PortfolioAnalytics
          money={{ available, negotiating, held: Math.max(0, escrow - negotiating) }}
          breakdown={{
            title: isFarmer ? "Raised by category" : "Invested by category",
            caption: isFarmer ? "Across your opportunities" : "Where your capital is working",
            slices: [...categoryTotals.entries()].map(([label, value]) => ({ label, value })),
          }}
          offers={offerCounts}
        />
      </section>

      <section aria-label={isFarmer ? "Listings" : "Investments"} className="border-t border-black/10 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {isFarmer ? "Listings and investors" : "Funded opportunities"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isFarmer
                ? "Open a listing to see each investor and their amount."
                : "Open an opportunity to review the terms you agreed."}
            </p>
          </div>
          <Link
            href={isFarmer ? "/listings/new" : "/listings"}
            className="group inline-flex items-center gap-2 text-sm font-semibold"
          >
            {isFarmer ? "New opportunity" : "Find opportunities"}
            <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {(isFarmer ? listings : investments).length === 0 ? (
          <EmptyState
            icon={isFarmer ? Sprout : TrendingUp}
            title={isFarmer ? "No opportunities yet" : "No investments yet"}
            description={
              isFarmer
                ? "Post your first opportunity to start receiving offers."
                : "Browse Explore and send an offer with your own terms."
            }
            className="mt-4"
          />
        ) : (
          <ul className="mt-5 divide-y divide-black/10 border-y border-black/10">
            {isFarmer
              ? listings.map((listing) => (
                  <li key={listing.id}>
                    <Link
                      href={`/listings/${listing.id}`}
                      className="group flex flex-wrap items-center justify-between gap-4 py-5 transition-colors hover:bg-white/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium group-hover:underline">{listing.title}</p>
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
                  </li>
                ))
              : investments.map((investment) => {
                  const listing = listingMap.get(investment.listing_id);
                  const nowValue = listing ? holdingValue(listing, investment) : Number(investment.amount);
                  const result = profitLoss(nowValue, Number(investment.amount));
                  return (
                    <li key={investment.id}>
                      <Link
                        href={`/listings/${investment.listing_id}`}
                        className="group flex flex-wrap items-center justify-between gap-4 py-5 transition-colors hover:bg-white/30"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium group-hover:underline">{listing?.title ?? "Opportunity"}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatCurrency(investment.amount)} invested on {formatDate(investment.created_at)} · worth{" "}
                            <span className={result.delta >= 0 ? "text-emerald-700" : "text-red-700"}>
                              {formatCurrency(nowValue)} ({signed(result.pct)}%)
                            </span>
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
                    </li>
                  );
                })}
          </ul>
        )}
      </section>

      <section aria-label="Offers" className="border-t border-black/10 pt-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Handshake className="size-4" /> Offers
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isFarmer
            ? "Investors can change your terms. Accept, adjust or reject each offer."
            : "Your offers and the farmer's responses."}
        </p>
        {offers.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No offers yet.</p>
        ) : (
          <ul className="mt-5 divide-y divide-black/10 border-y border-black/10">
            {offers.map((offer) => (
              <li key={offer.id}>
                <Link
                  href={`/messages/${offer.id}`}
                  className="group flex flex-wrap items-center justify-between gap-3 py-5 transition-colors hover:bg-white/30"
                >
                  <div>
                    <p className="font-medium tabular-nums">{formatCurrency(offer.amount)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {listingMap.get(offer.listing_id)?.title ?? "Opportunity"} · {formatDate(offer.updated_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={offer.status} />
                    <ArrowUpRight className="size-4 text-muted-foreground" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Transactions" className="border-t border-black/10 pt-8">
        <h2 className="text-lg font-semibold tracking-tight">Recent transactions</h2>
        {transactions.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="No transactions yet"
            description="Add money to get started. Deposits and investments will appear here."
            className="mt-4"
          />
        ) : (
          <ul className="mt-4 divide-y divide-black/10 border-y border-black/10">
            {transactions.map((transaction) => {
              const type = transaction.type as TransactionType;
              const isCredit = creditTypes.includes(type);
              return (
                <li key={transaction.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-full",
                        isCredit ? "bg-emerald-500/10 text-emerald-700" : "bg-black/5 text-muted-foreground"
                      )}
                    >
                      {isCredit ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{typeLabels[type] ?? type}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {transaction.description ?? transaction.reference} · {formatDateTime(transaction.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn("text-sm font-semibold tabular-nums", isCredit && "text-emerald-700")}>
                      {isCredit ? "+" : "−"}
                      {formatCurrency(transaction.amount)}
                    </p>
                    <StatusBadge status={transaction.status} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
