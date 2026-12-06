import { ArrowUpRight, ArrowDownLeft, Eye, MoreHorizontal } from "lucide-react";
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
  return (
    <section className="relative rounded-[28px] bg-gradient-to-br from-emerald-700 via-[#075c2d] to-[#03391c] p-6 text-white shadow-[0_18px_40px_rgba(6,78,34,0.28)]">
      <div className="flex items-center gap-2 text-sm text-emerald-100/80">
        <span>{label}</span>
        <Eye className="size-4" />
        <button type="button" className="ml-auto rounded-full p-1 hover:bg-white/10" aria-label="More options">
          <MoreHorizontal className="size-5" />
        </button>
      </div>
      <p className="font-display mt-3 text-[34px] font-bold leading-none tracking-tight">{formatCurrency(balance)}</p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={onInvest}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-brand shadow-sm transition-transform active:scale-95"
        >
          <ArrowUpRight className="size-4" /> Invest
        </button>
        <button
          type="button"
          onClick={onWithdraw}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 text-sm font-semibold text-white transition-transform active:scale-95"
        >
          <ArrowDownLeft className="size-4" /> Withdraw
        </button>
      </div>
    </section>
  );
}
