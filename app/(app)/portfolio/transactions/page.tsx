import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, ReceiptText } from "lucide-react";
import { PortfolioSubpage } from "@/components/portfolio/portfolio-subpage";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadPortfolio } from "@/lib/portfolio-data";
import { getProfile } from "@/lib/supabase/server";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import type { TransactionType } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Transactions" };

const typeLabels: Record<TransactionType, string> = {
  deposit: "Wallet deposit",
  investment: "Investment",
  investment_return: "Investment return",
  disbursement: "Approved funds released",
  refund: "Refund",
};
const creditTypes: TransactionType[] = ["deposit", "investment_return", "refund", "disbursement"];

export default async function TransactionsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin");
  if (profile.role === "admin") redirect("/admin");
  const { transactions } = await loadPortfolio(profile);

  return (
    <PortfolioSubpage title="Transactions" description="Every deposit, investment, return and refund on your account.">
      {transactions.length === 0 ? (
        <EmptyState icon={ReceiptText} title="No transactions yet" description="Add money to get started. Deposits and investments will appear here." />
      ) : (
        <ul className="divide-y divide-black/10 border-y border-black/10">
          {transactions.map((transaction) => {
            const type = transaction.type as TransactionType;
            const isCredit = creditTypes.includes(type);
            return (
              <li key={transaction.id} className="flex items-center justify-between gap-4 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", isCredit ? "bg-emerald-500/10 text-emerald-700" : "bg-black/5 text-muted-foreground")}>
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
    </PortfolioSubpage>
  );
}
