import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency } from "@/lib/utils";
import { SellPanel } from "./sell-panel";

export const dynamic = "force-dynamic";

type Holding = {
  units: number;
  dividends_received: number;
  companies: { id: string; name: string; ticker: string; price: number; total_shares: number; status: string; verified: boolean } | null;
};

/** The shares Clover has kept as its fee on company offerings. */
export default async function AdminSharesPage() {
  const admin = await requireAdminPage();
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data } = await db
    .from("company_holdings")
    .select("units, dividends_received, companies(id, name, ticker, price, total_shares, status, verified)")
    .eq("user_id", admin.id)
    .gt("units", 0);
  const holdings = ((data ?? []) as unknown as Holding[])
    .filter((row) => row.companies)
    .map((row) => ({ ...row, value: Number(row.units) * Number(row.companies!.price) }))
    .sort((a, b) => b.value - a.value);
  const total = holdings.reduce((sum, row) => sum + row.value, 0);
  const dividends = holdings.reduce((sum, row) => sum + Number(row.dividends_received), 0);

  return (
    <div className="mx-auto w-full max-w-3xl pb-6">
      <AutoRefresh seconds={5} />
      <h1 className="text-2xl font-semibold tracking-tight">Shares we hold</h1>
      <p className="mt-1 text-sm text-muted-foreground">Clover keeps a slice of every company offering as its fee.</p>

      <dl className="mt-5 grid grid-cols-3 border-y border-black/10">
        <div className="py-4">
          <dt className="text-xs text-muted-foreground">Companies</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{holdings.length}</dd>
        </div>
        <div className="border-l border-black/10 py-4 pl-4">
          <dt className="text-xs text-muted-foreground">Value</dt>
          <dd className="font-display mt-1 truncate text-xl font-semibold tabular-nums">{formatCurrency(total, { compact: true })}</dd>
        </div>
        <div className="border-l border-black/10 py-4 pl-4">
          <dt className="text-xs text-muted-foreground">Dividends earned</dt>
          <dd className="mt-1 truncate text-xl font-semibold tabular-nums">{formatCurrency(dividends, { compact: true })}</dd>
        </div>
      </dl>

      {holdings.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">No shares yet. They arrive when a company lists shares for sale.</p>
      ) : (
        <>
        <div className="mt-4">
          <SellPanel held={holdings.length} price={0} />
        </div>
        <ul className="divide-y divide-black/10 border-b border-black/10">
          {holdings.map((row) => {
            const company = row.companies!;
            const stake = (Number(row.units) / Number(company.total_shares)) * 100;
            return (
              <li key={company.id}>
                <Link href={`/admin/shares/${company.ticker}`} className="flex items-center gap-4 py-4 transition-colors hover:bg-white/30">
                  <span className="w-14 shrink-0 text-sm font-semibold tracking-wide text-emerald-700">{company.ticker}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{company.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {Number(row.units).toLocaleString("en-NG")} shares · {stake.toFixed(2)}% of the company
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums">{formatCurrency(row.value)}</span>
                    <span className="block text-xs tabular-nums text-muted-foreground">at {formatCurrency(Number(company.price))}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
        </>
      )}
    </div>
  );
}
