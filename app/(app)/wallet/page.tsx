import type { SupabaseClient } from "@supabase/supabase-js";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  ReceiptText,
  Wallet as WalletIcon,
  XCircle,
} from "lucide-react";

import { DepositDialog } from "@/app/(app)/wallet/deposit-dialog";
import { MobileWallet, ResponsiveWallet } from "@/components/mobile/mobile-wallet";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import type { Transaction, TransactionType } from "@/lib/types";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wallet | Clover",
  description: "Fund your wallet and review your Clover transaction history.",
};

const typeLabels: Record<TransactionType, string> = {
  deposit: "Wallet deposit",
  investment: "Investment",
  investment_return: "Investment return",
  disbursement: "Disbursement",
  refund: "Refund",
};

const creditTypes: TransactionType[] = ["deposit", "investment_return", "refund"];

export default async function WalletPage({
  searchParams,
}: {
  searchParams?: { deposit?: string | string[] };
}) {
  // The generated Database type omits the Relationships key required by
  // supabase-js 2.110, which otherwise narrows query results to `never`.
  const supabase = createClient() as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/signin");

  const [profileResult, walletResult, transactionsResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("*").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const role = profileResult.data?.role ?? "investor";
  const balance = Number(walletResult.data?.balance ?? 0);
  const escrowBalance = Number(walletResult.data?.escrow_balance ?? 0);
  // Deposit credits create an internal ledger row; the pending row already
  // represents the same payment in the history.
  const transactions = ((transactionsResult.data ?? []) as Transaction[]).filter(
    (transaction) => !transaction.reference.startsWith("CR-")
  );
  const totalInvested = transactions
    .filter((item) => item.type === "investment" && item.status === "completed")
    .reduce((total, item) => total + Number(item.amount), 0);

  const rawDeposit = searchParams?.deposit;
  const depositStatus = Array.isArray(rawDeposit) ? rawDeposit[0] : rawDeposit;

  const desktop = (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Wallet</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fund your account, track investments and review every transaction.
          </p>
        </div>
        <DepositDialog autoOpen={depositStatus === "open"} />
      </div>

      {depositStatus === "success" ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-medium">Deposit successful</p>
            <p className="mt-0.5 text-emerald-700">
              Your payment has been confirmed and your wallet balance is updated.
            </p>
          </div>
        </div>
      ) : null}

      {depositStatus === "failed" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <XCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div>
            <p className="font-medium">Deposit could not be confirmed</p>
            <p className="mt-0.5 text-red-700">
              If you completed the payment, it may still be processing. Try again in a few minutes
              or contact support if the funds do not appear.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Available balance"
          value={formatCurrency(balance)}
          hint="Ready to invest in verified opportunities"
          icon={WalletIcon}
        />
        <StatCard
          label={role === "farmer" ? "Farmer escrow balance" : "Escrow balance"}
          value={formatCurrency(escrowBalance)}
          hint={
            role === "farmer"
              ? "Pooled investment funds — available only via investor-approved disbursement"
              : "Funds held for the opportunities you back"
          }
          icon={Landmark}
        />
      </div>

      <Card>
        <CardHeader className="border-b pb-4">
          <CardTitle className="text-base">Transaction history</CardTitle>
          <CardDescription>Your most recent wallet activity.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {transactions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Transaction</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((transaction) => {
                  const type = transaction.type as TransactionType;
                  const isCredit = creditTypes.includes(type);
                  return (
                    <TableRow key={transaction.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-full",
                              isCredit
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="size-4" />
                            ) : (
                              <ArrowUpRight className="size-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium">{typeLabels[type] ?? type}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {transaction.description ?? transaction.reference}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "whitespace-nowrap text-right font-medium tabular-nums",
                          isCredit && "text-emerald-700"
                        )}
                      >
                        {isCredit ? "+" : "−"}
                        {formatCurrency(transaction.amount)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={transaction.status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-muted-foreground">
                        {formatDateTime(transaction.created_at)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={ReceiptText}
              title="No transactions yet"
              description="Fund your wallet to get started. Your deposits and investments will appear here."
              className="m-6"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );

  return (
    <ResponsiveWallet
      desktop={desktop}
      mobile={
        <MobileWallet
          balance={balance}
          escrowBalance={escrowBalance}
          totalInvested={totalInvested}
          transactions={transactions}
          role={role}
          depositOpen={depositStatus === "open"}
          depositStatus={
            depositStatus === "success" || depositStatus === "failed" ? depositStatus : undefined
          }
        />
      }
    />
  );
}
