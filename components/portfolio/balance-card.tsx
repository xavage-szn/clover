import { Lock, TrendingUp, Wallet } from "lucide-react";
import { VirtualCard } from "@/components/portfolio/virtual-card";
import Link from "next/link";
import { Plus } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

/** The total balance, a flip-over virtual debit card, and the money split listed beneath. */
export function BalanceCard({
  holder,
  cardTail,
  expiry,
  total,
  available,
  invested,
  escrow,
  investedLabel,
}: {
  holder: string;
  cardTail: string;
  expiry: string;
  total: number;
  available: number;
  invested: number;
  escrow: number;
  investedLabel: string;
}) {
  const rows = [
    { label: "Available to withdraw", value: available, icon: Wallet, tone: "text-emerald-700 bg-emerald-500/10" },
    { label: investedLabel, value: invested, icon: TrendingUp, tone: "text-sky-700 bg-sky-500/10" },
    { label: "Funds in escrow", value: escrow, icon: Lock, tone: "text-amber-700 bg-amber-500/10" },
  ];

  return (
    <section aria-label="Balance" className="mx-auto w-full max-w-xl">
      <div className="mb-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Total balance</p>
        <p className="font-display mt-1 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">{formatCurrency(total)}</p>
      </div>

      <VirtualCard holder={holder} last4={cardTail} expiry={expiry} />

      {/* Breakdown under the card */}
      <ul className="mt-6 divide-y divide-black/10 border-y border-black/10">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.label} className="flex items-center justify-between gap-4 py-4">
              <span className="flex items-center gap-3 text-sm">
                <span className={`flex size-9 items-center justify-center rounded-full ${row.tone}`}>
                  <Icon className="size-4" />
                </span>
                {row.label}
              </span>
              <span className="text-base font-semibold tabular-nums">{formatCurrency(row.value)}</span>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 flex justify-center">
        <Link
          href="/portfolio/deposit"
          className="group inline-flex items-center gap-3 text-sm font-semibold"
        >
          <span className="flex size-10 items-center justify-center rounded-full border border-black/80 transition-all duration-300 group-hover:rotate-90 group-hover:bg-black group-hover:text-white">
            <Plus className="size-4" />
          </span>
          Add money
        </Link>
      </div>
    </section>
  );
}
