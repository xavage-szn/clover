"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Landmark,
  Plus,
  ReceiptText,
  Send,
  ShieldCheck,
  TrendingUp,
  Wallet as WalletIcon,
  XCircle,
} from "lucide-react";

import { DepositDialog } from "@/app/(app)/wallet/deposit-dialog";
import { PrimaryButton } from "@/components/mobile/primary-button";
import { Dialog } from "@/components/ui/dialog";
import type { Transaction, TransactionType, UserRole } from "@/lib/types";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

const typeLabels: Record<TransactionType, string> = {
  deposit: "Wallet deposit",
  investment: "Investment",
  investment_return: "Investment return",
  disbursement: "Disbursement",
  refund: "Refund",
};

const creditTypes: TransactionType[] = ["deposit", "investment_return", "refund"];

export type MobileWalletProps = {
  balance: number;
  escrowBalance: number;
  totalInvested: number;
  transactions: Transaction[];
  role: UserRole;
  depositOpen?: boolean;
  depositStatus?: "success" | "failed";
};

export function MobileWallet({
  balance,
  escrowBalance,
  totalInvested,
  transactions,
  role,
  depositOpen = false,
  depositStatus,
}: MobileWalletProps) {
  // DepositDialog owns its open state and is initialised from `autoOpen`.
  // Remounting with a new key lets the mobile action buttons open it on demand;
  // its own trigger button is hidden by the wrapper below.
  const [depositKey, setDepositKey] = React.useState(depositOpen ? 1 : 0);
  const [action, setAction] = React.useState<"withdraw" | "transfer" | null>(null);
  const [pendingOpen, setPendingOpen] = React.useState(false);
  const [investedOpen, setInvestedOpen] = React.useState(false);

  const pending = transactions.filter((item) => item.status === "pending");
  const investments = transactions.filter(
    (item) => item.type === "investment" && item.status === "completed"
  );
  const pendingAmount = pending.reduce((total, item) => total + Number(item.amount), 0);

  return (
    <div className="animate-page mx-auto w-full max-w-lg space-y-5 px-4 pb-10 pt-6">
      <div className="flex items-end justify-between gap-4 px-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Your money
          </p>
          <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-foreground">
            Wallet
          </h1>
        </div>
        <span className="mb-1 rounded-full border border-emerald-100 bg-white/70 px-3 py-1 text-[11px] font-semibold text-emerald-700">
          Sandbox
        </span>
      </div>

      {depositStatus === "success" ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/80 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">Deposit successful</p>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-700">
              Your payment was confirmed and your available balance is up to date.
            </p>
          </div>
        </div>
      ) : null}

      {depositStatus === "failed" ? (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50/80 p-4 text-sm text-red-900">
          <XCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Deposit could not be confirmed</p>
            <p className="mt-0.5 text-xs leading-relaxed text-red-700">
              If you paid already it may still be processing. Try again shortly or contact support.
            </p>
          </div>
        </div>
      ) : null}

      <section className="relative overflow-hidden rounded-[28px] border border-emerald-100 bg-gradient-to-br from-white via-[#f3fbf6] to-[#e6f5ec] p-6 shadow-[0_16px_38px_rgba(16,80,48,0.08)]">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">
          <WalletIcon className="size-4" /> Available balance
        </div>
        <p className="mt-4 text-[36px] font-bold leading-none tracking-tight text-brand">
          {formatCurrency(balance)}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Ready to back an opportunity. This is <span className="font-semibold text-slate-600">not</span> the money held in escrow.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <PrimaryButton
            onClick={() => setDepositKey((key) => key + 1)}
            className="h-12 text-[13px]"
          >
            <Plus className="size-4" /> Deposit
          </PrimaryButton>
          <PrimaryButton
            variant="outline"
            onClick={() => setAction("withdraw")}
            className="h-12 text-[13px]"
          >
            <ArrowUpRight className="size-4" /> Withdraw
          </PrimaryButton>
        </div>
        <PrimaryButton
          variant="mint"
          onClick={() => setAction("transfer")}
          className="mt-2.5 h-12 text-[13px]"
        >
          <Send className="size-4" /> Transfer
        </PrimaryButton>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setInvestedOpen(true)}
          className="rounded-[22px] border border-black/5 bg-white/70 p-4 text-left shadow-[0_8px_24px_rgba(16,80,48,0.05)] transition-transform active:scale-[0.98]"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <TrendingUp className="size-4" />
          </span>
          <span className="mt-3 block text-[11px] font-medium text-slate-500">Total invested</span>
          <span className="mt-1 block text-lg font-bold tabular-nums text-foreground">
            {formatCurrency(totalInvested)}
          </span>
          <span className="mt-2 flex items-center gap-0.5 text-[11px] text-emerald-700">
            Details <ChevronRight className="size-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPendingOpen(true)}
          className="rounded-[22px] border border-black/5 bg-white/70 p-4 text-left shadow-[0_8px_24px_rgba(16,80,48,0.05)] transition-transform active:scale-[0.98]"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <Clock3 className="size-4" />
          </span>
          <span className="mt-3 block text-[11px] font-medium text-slate-500">Pending</span>
          <span className="mt-1 block text-lg font-bold tabular-nums text-foreground">
            {formatCurrency(pendingAmount)}
          </span>
          <span className="mt-2 flex items-center gap-0.5 text-[11px] text-amber-700">
            {pending.length} transaction{pending.length === 1 ? "" : "s"}{" "}
            <ChevronRight className="size-3" />
          </span>
        </button>
      </div>

      <section className="flex items-start gap-3 rounded-[22px] border border-black/5 bg-white/70 p-4 shadow-[0_8px_24px_rgba(16,80,48,0.05)]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Landmark className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            {role === "farmer" ? "Committed investor funds" : "Funds in escrow"}
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
            {formatCurrency(escrowBalance)}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {role === "farmer"
              ? "Pooled funds from investors. Released only through an investor-approved disbursement."
              : "Set aside for opportunities you back. Released only when both parties agree — it is not spendable from your available balance."}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-foreground">Transaction history</h2>
          <span className="text-[11px] text-slate-400">{transactions.length} records</span>
        </div>
        <div className="overflow-hidden rounded-[24px] border border-black/5 bg-white/70 shadow-[0_8px_24px_rgba(16,80,48,0.05)]">
          {transactions.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <ReceiptText className="size-8 text-emerald-200" />
              <p className="text-sm font-semibold text-foreground">No transactions yet</p>
              <p className="text-xs leading-relaxed text-slate-500">
                Fund your wallet to get started. Your deposits and investments will show up here.
              </p>
            </div>
          ) : (
            transactions.map((transaction) => {
              const type = transaction.type as TransactionType;
              const isCredit = creditTypes.includes(type);
              const status = transaction.status ?? "pending";
              return (
                <div
                  key={transaction.id}
                  className="flex items-center gap-3 border-b border-black/5 px-4 py-3.5 last:border-0"
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full",
                      isCredit ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {isCredit ? (
                      <ArrowDownLeft className="size-4" />
                    ) : (
                      <ArrowUpRight className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {typeLabels[type] ?? type}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {transaction.description ?? transaction.reference}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDateTime(transaction.created_at)} ·{" "}
                      <span
                        className={cn(
                          "font-semibold capitalize",
                          status === "completed" && "text-emerald-700",
                          status === "pending" && "text-amber-700",
                          status === "failed" && "text-red-600"
                        )}
                      >
                        {status}
                      </span>
                    </p>
                  </div>
                  <p
                    className={cn(
                      "shrink-0 text-sm font-bold tabular-nums text-foreground",
                      isCredit && "text-emerald-700"
                    )}
                  >
                    {isCredit ? "+" : "−"}
                    {formatCurrency(transaction.amount)}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </section>

      <p className="px-2 pb-2 text-center text-[11px] leading-relaxed text-slate-400">
        Clover is a test platform. Deposits use Paystack test mode; no real money is moved.
      </p>

      <div className="[&>button]:hidden">
        <DepositDialog key={depositKey} autoOpen={depositKey > 0} />
      </div>

      <Dialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={action === "transfer" ? "Transfer funds" : "Withdraw funds"}
        description="Sandbox demo — no money is moved."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-amber-900">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <p className="text-xs leading-relaxed">
              Withdrawals and bank transfers are available in production only. This demo runs in
              Paystack test mode.
            </p>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Nothing will be debited and your available balance of{" "}
            <span className="font-semibold text-foreground">{formatCurrency(balance)}</span> stays
            unchanged. You can still explore deposits, investing and escrow flows.
          </p>
          <PrimaryButton onClick={() => setAction(null)}>Got it</PrimaryButton>
        </div>
      </Dialog>

      <Dialog
        open={investedOpen}
        onOpenChange={setInvestedOpen}
        title="Total invested"
        description="Your completed investment transactions."
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-emerald-50/80 p-4">
            <p className="text-xs font-medium text-emerald-800">Lifetime invested</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-brand">
              {formatCurrency(totalInvested)}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-700">
              Across {investments.length} completed investment
              {investments.length === 1 ? "" : "s"}. Committed funds are tracked separately in escrow.
            </p>
          </div>
          {investments.length === 0 ? (
            <p className="py-2 text-center text-sm text-muted-foreground">
              You haven&apos;t completed an investment yet.
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {investments.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{typeLabels[item.type] ?? item.type}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDateTime(item.created_at)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatCurrency(item.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Dialog>

      <Dialog
        open={pendingOpen}
        onOpenChange={setPendingOpen}
        title="Pending transactions"
        description="Payments still awaiting confirmation."
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-800">Awaiting confirmation</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-900">
              {formatCurrency(pendingAmount)}
            </p>
          </div>
          {pending.length === 0 ? (
            <p className="py-2 text-center text-sm text-muted-foreground">
              Nothing pending. Your transactions are all settled.
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {pending.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{typeLabels[item.type] ?? item.type}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDateTime(item.created_at)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatCurrency(item.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}

/**
 * Mounts a single wallet variant on the client so the two DepositDialog
 * instances never fight over the same `?deposit=open` query parameter.
 * Desktop is rendered on the server for a stable first paint.
 */
export function ResponsiveWallet({
  desktop,
  mobile,
}: {
  desktop: React.ReactNode;
  mobile: React.ReactNode;
}) {
  const [isDesktop, setIsDesktop] = React.useState(true);

  React.useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return <>{isDesktop ? desktop : mobile}</>;
}
