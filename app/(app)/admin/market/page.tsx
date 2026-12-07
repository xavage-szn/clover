import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  name: string;
  ticker: string;
  sector: string;
  status: string;
  verified: boolean | null;
  price: number;
  initial_price: number;
  total_shares: number;
};

/** Every company on the platform: name, ticker, value and profit or loss since it listed. */
export default async function AdminCompaniesMarketPage() {
  await requireAdminPage();
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data } = await db.from("companies").select("id, name, ticker, sector, status, verified, price, initial_price, total_shares");

  const companies = ((data ?? []) as Row[])
    .map((row) => {
      const price = Number(row.price);
      const start = Number(row.initial_price);
      const shares = Number(row.total_shares);
      return { ...row, value: price * shares, pnl: (price - start) * shares, pnlPct: start > 0 ? ((price - start) / start) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);

  const totalValue = companies.reduce((sum, item) => sum + item.value, 0);
  const totalPnl = companies.reduce((sum, item) => sum + item.pnl, 0);
  const live = companies.filter((item) => item.status === "live").length;

  return (
    <div className="mx-auto w-full max-w-3xl pb-6">
      <AutoRefresh seconds={5} />
      <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>

      <dl className="mt-5 grid grid-cols-3 border-y border-black/10">
        <div className="py-4">
          <dt className="text-xs text-muted-foreground">Companies</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">
            {companies.length} <span className="text-xs font-normal text-muted-foreground">{live} live</span>
          </dd>
        </div>
        <div className="border-l border-black/10 py-4 pl-4">
          <dt className="text-xs text-muted-foreground">Total value</dt>
          <dd className="font-display mt-1 truncate text-xl font-semibold tabular-nums">{formatCurrency(totalValue, { compact: true })}</dd>
        </div>
        <div className="border-l border-black/10 py-4 pl-4">
          <dt className="text-xs text-muted-foreground">Profit or loss</dt>
          <dd className={cn("mt-1 truncate text-xl font-semibold tabular-nums", totalPnl >= 0 ? "text-emerald-700" : "text-destructive")}>
            {totalPnl >= 0 ? "+" : "-"}
            {formatCurrency(Math.abs(totalPnl), { compact: true })}
          </dd>
        </div>
      </dl>

      {companies.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">No companies yet. They appear as soon as one registers.</p>
      ) : (
        <ul className="divide-y divide-black/10 border-b border-black/10">
          {companies.map((company) => (
            <li key={company.id}>
              <Link href={`/admin/market/${company.ticker}`} className="flex items-center gap-4 py-3.5 transition-colors hover:bg-white/30">
                <span className="w-14 shrink-0 text-sm font-semibold tracking-wide text-emerald-700">{company.ticker}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {company.name}
                    {company.verified ? <VerifiedBadge className="ml-1.5" /> : null}
                  </span>
                  <span className="block truncate text-xs capitalize text-muted-foreground">
                    {company.sector} · {company.status}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-semibold tabular-nums">{formatCurrency(company.value, { compact: true })}</span>
                  <span className={cn("block text-xs font-medium tabular-nums", company.pnl >= 0 ? "text-emerald-700" : "text-destructive")}>
                    {company.pnl >= 0 ? "+" : ""}
                    {company.pnlPct.toFixed(1)}%
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
