import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, ReceiptText } from "lucide-react";
import { PortfolioAnalytics } from "@/components/portfolio/portfolio-analytics";
import { PortfolioSubpage } from "@/components/portfolio/portfolio-subpage";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadPortfolio } from "@/lib/portfolio-data";
import { getProfile } from "@/lib/supabase/server";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import type { TransactionType } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Portfolio analytics" };

const typeLabels: Record<TransactionType, string> = {
  deposit: "Wallet deposit",
  investment: "Investment",
  investment_return: "Investment return",
  disbursement: "Approved funds released",
  refund: "Refund",
};
// A disbursement is only ever recorded for the farmer receiving the approved funds.
const creditTypes: TransactionType[] = ["deposit", "investment_return", "refund", "disbursement"];

export default async function PortfolioAnalyticsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin");
  if (profile.role === "admin") redirect("/admin");

  const { isFarmer, listings, investments, offers, listingMap, available, escrow, negotiating, transactions } =
    await loadPortfolio(profile);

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

  const recent = transactions.slice(0, 8);

  return (
    <PortfolioSubpage title="Analytics" description="How your money is split and working, and your latest transactions.">
      <PortfolioAnalytics
        money={{ available, negotiating, held: Math.max(0, escrow - negotiating) }}
        breakdown={{
          title: isFarmer ? "Raised by category" : "Invested by category",
          caption: isFarmer ? "Across your opportunities" : "Where your capital is working",
          slices: [...categoryTotals.entries()].map(([label, value]) => ({ label, value })),
        }}
        offers={offerCounts}
      />

      <section aria-label="Transactions" className="border-t border-black/10 pt-8">
        <h2 className="text-lg font-semibold tracking-tight">Recent transactions</h2>
        {recent.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="No transactions yet"
            description="Add money to get started. Deposits and investments will appear here."
            className="mt-4"
          />
        ) : (
          <ul className="mt-4 divide-y divide-black/10 border-y border-black/10">
            {recent.map((transaction) => {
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
    </PortfolioSubpage>
  );
}
