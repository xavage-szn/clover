import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

/** The money split in one compact strip, plus the way to add money. */
export function BalanceCard({
  available,
  invested,
  escrow,
  investedLabel,
}: {
  available: number;
  invested: number;
  escrow: number;
  investedLabel: string;
}) {
  const rows = [
    { label: "Available", value: available },
    { label: investedLabel, value: invested },
    { label: "In escrow", value: escrow },
  ];

  return (
    <section aria-label="Balance" className="mx-auto w-full max-w-xl">
      <ul className="grid grid-cols-3 divide-x divide-black/10 border-y border-black/10">
        {rows.map((row) => (
          <li key={row.label} className="px-2 py-3 text-center">
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{row.label}</p>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums sm:text-base">
              {formatCurrency(row.value, { compact: true })}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-center gap-8">
        <Link href="/portfolio/deposit" className="group inline-flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex size-9 items-center justify-center rounded-full border border-black/80 transition-all duration-300 group-hover:rotate-90 group-hover:bg-black group-hover:text-white">
            <Plus className="size-4" />
          </span>
          Add money
        </Link>
        <Link href="/portfolio/withdraw" className="group inline-flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex size-9 items-center justify-center rounded-full border border-black/80 transition-all duration-300 group-hover:bg-black group-hover:text-white">
            <ArrowUpRight className="size-4" />
          </span>
          Withdraw
        </Link>
      </div>
    </section>
  );
}
