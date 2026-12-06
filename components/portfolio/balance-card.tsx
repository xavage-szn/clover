import { Landmark, Lock, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

/** Debit-card style summary of the user's total balance, with the money split listed beneath. */
export function BalanceCard({
  holder,
  cardTail,
  total,
  available,
  invested,
  escrow,
  investedLabel,
}: {
  holder: string;
  cardTail: string;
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
      {/* The card */}
      <div className="relative aspect-[1.6/1] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-800 to-emerald-950 p-6 text-white shadow-[0_24px_60px_rgba(6,78,45,0.35)] sm:p-7">
        <div aria-hidden className="absolute -right-16 -top-20 size-64 rounded-full bg-emerald-300/25 blur-3xl" />
        <div aria-hidden className="absolute -bottom-24 -left-10 size-64 rounded-full bg-lime-300/15 blur-3xl" />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(135deg,#fff_0,#fff_1px,transparent_1px,transparent_14px)]"
        />

        <div className="relative flex h-full flex-col justify-between">
          <div className="flex items-start justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/clover.png" alt="Clover" className="h-7 w-auto brightness-0 invert" />
            <Landmark className="size-6 text-white/70" aria-hidden />
          </div>

          <div>
            {/* Card chip */}
            <span
              aria-hidden
              className="mb-4 block h-8 w-11 rounded-md bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500 shadow-inner"
            />
            <p className="text-xs uppercase tracking-[0.2em] text-white/70">Total balance</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
              {formatCurrency(total)}
            </p>
          </div>

          <div className="flex items-end justify-between text-xs">
            <span className="max-w-[60%] truncate font-medium uppercase tracking-widest text-white/85">{holder}</span>
            <span className="font-mono tracking-[0.25em] text-white/75">•••• {cardTail}</span>
          </div>
        </div>
      </div>

      {/* Breakdown under the card */}
      <ul className="mt-5 divide-y divide-black/10 border-y border-black/10">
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
