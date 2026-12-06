"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

export function AccountBalanceCard({
  balance,
  label = "Portfolio Balance",
  onInvest,
  onWithdraw,
}: {
  balance: number;
  label?: string;
  onInvest?: () => void;
  onWithdraw?: () => void;
}) {
  const [hidden, setHidden] = React.useState(false);

  return (
    <section className="relative overflow-hidden rounded-[32px] border border-white/70 bg-gradient-to-br from-white via-white/90 to-emerald-50/80 p-5 shadow-[0_18px_44px_rgba(16,80,48,0.10)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-emerald-200/30 blur-3xl"
      />
      <div className="relative">
        <div className="flex items-center gap-2 text-[15px] font-medium text-slate-600">
          <span>{label}</span>
          <button
            type="button"
            onClick={() => setHidden((value) => !value)}
            aria-label={hidden ? "Show balance" : "Hide balance"}
            aria-pressed={hidden}
            className="flex size-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-black/5"
          >
            {hidden ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </div>

        <p className="font-display mt-1 text-[38px] font-bold leading-none tracking-tight tabular-nums text-foreground">
          {hidden ? "₦••••••" : formatCurrency(balance)}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onInvest}
            className="flex h-14 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-emerald-600 to-emerald-800 text-[15px] font-semibold text-white shadow-[0_10px_22px_rgba(6,78,34,0.28)] transition-transform active:scale-95"
          >
            <ArrowUpRight className="size-[18px]" /> Invest
          </button>
          <button
            type="button"
            onClick={onWithdraw}
            className="flex h-14 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-foreground shadow-[0_8px_20px_rgba(16,80,48,0.10)] transition-transform active:scale-95"
          >
            <ArrowDownLeft className="size-[18px]" /> Withdraw
          </button>
        </div>
      </div>
    </section>
  );
}
