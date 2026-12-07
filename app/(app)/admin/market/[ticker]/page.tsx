import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { PriceChart } from "@/components/trade/price-chart";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { requireAdminPage } from "@/lib/admin/guard";
import { loadCompanyByTicker, loadPrices, loadRecentTrades } from "@/lib/market-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** One company on a single screen: the numbers, the chart, who holds it and what traded. */
export default async function AdminCompanyPage({ params }: { params: { ticker: string } }) {
  await requireAdminPage();
  const company = await loadCompanyByTicker(params.ticker);
  if (!company) notFound();
  const row = company as unknown as Record<string, any>;

  const db = createAdminClient() as unknown as SupabaseClient;
  const [prices, trades, holders, owner] = await Promise.all([
    loadPrices(company.id),
    loadRecentTrades(company.id),
    db
      .from("company_holdings")
      .select("units, profiles(full_name)")
      .eq("company_id", company.id)
      .gt("units", 0)
      .order("units", { ascending: false })
      .limit(4),
    db.from("profiles").select("full_name").eq("id", row.owner_id).maybeSingle(),
  ]);

  const price = Number(row.price);
  const start = Number(row.initial_price);
  const shares = Number(row.total_shares);
  const value = price * shares;
  const pnl = (price - start) * shares;
  const pnlPct = start > 0 ? ((price - start) / start) * 100 : 0;
  const up = pnl >= 0;
  const top = ((holders.data ?? []) as unknown as { units: number; profiles: { full_name: string } | null }[]).map((item) => ({
    name: item.profiles?.full_name ?? "Holder",
    units: Number(item.units),
  }));

  const stats: [string, string, boolean?][] = [
    ["Share price", formatCurrency(price)],
    ["Value", formatCurrency(value, { compact: true })],
    ["Profit or loss", `${up ? "+" : "-"}${formatCurrency(Math.abs(pnl), { compact: true })}`, up],
    ["Profit earned", formatCurrency(Number(row.profit_total ?? 0), { compact: true })],
    ["Dividends paid", formatCurrency(Number(row.dividends_total ?? 0), { compact: true })],
    ["Reserve", formatCurrency(Number(row.liquidity ?? 0), { compact: true })],
  ];

  return (
    <div className="admin-fit mx-auto flex w-full max-w-4xl flex-col">
      <AutoRefresh seconds={4} />
      <Link href="/admin/market" className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Companies
      </Link>

      <div className="mt-3 flex shrink-0 items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            {company.ticker} · {String(row.status)} · {String(row.sector)}
          </p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">
            {company.name}
            {row.verified ? <VerifiedBadge className="ml-2" /> : null}
          </h1>
        </div>
        <p className={cn("shrink-0 text-lg font-semibold tabular-nums", up ? "text-emerald-700" : "text-destructive")}>
          {up ? "+" : ""}
          {pnlPct.toFixed(1)}%
        </p>
      </div>

      <dl className="mt-3 grid shrink-0 grid-cols-3 border-y border-black/10 lg:grid-cols-6">
        {stats.map(([label, text, positive], index) => (
          <div key={label} className={cn("px-1 py-2.5 lg:px-3", index % 3 !== 0 && "border-l border-black/10 pl-3", index >= 3 && "border-t border-black/10 lg:border-t-0", index > 0 && index % 3 === 0 && "lg:border-l lg:border-black/10")}>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
            <dd className={cn("mt-1 truncate text-sm font-semibold tabular-nums sm:text-base", positive === false && "text-destructive", positive === true && "text-emerald-700")}>{text}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid min-h-0 flex-1 gap-x-8 gap-y-3 overflow-hidden lg:grid-cols-2">
        <div className="min-h-0 overflow-hidden">
          <PriceChart points={prices} />
        </div>

        <div className="min-h-0 space-y-3 overflow-hidden">
          <section>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">About</h2>
            <dl className="mt-1 divide-y divide-black/10 border-y border-black/10 text-sm">
              {[
                ["Founder", owner.data ? (owner.data as { full_name: string }).full_name : "Unknown"],
                ["Shares", `${shares.toLocaleString("en-NG")} · ${Number(row.market_units ?? 0).toLocaleString("en-NG")} on the market`],
                ["Registered", formatDateTime(String(row.created_at))],
                ["Listed", row.went_live_at ? formatDateTime(String(row.went_live_at)) : "Not yet"],
              ].map(([label, text]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-1.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="truncate text-right font-medium">{text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Biggest holders</h2>
            {top.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">No holders yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-black/10 border-y border-black/10 text-sm">
                {top.map((holder, index) => (
                  <li key={`${holder.name}-${index}`} className="flex items-center justify-between gap-4 py-1.5">
                    <span className="truncate">{holder.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {holder.units.toLocaleString("en-NG")} · {((holder.units / shares) * 100).toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hidden lg:block">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Latest trades</h2>
            {trades.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">No trades yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-black/10 border-y border-black/10 text-sm">
                {trades.slice(0, 3).map((trade) => (
                  <li key={trade.id} className="flex items-center justify-between gap-4 py-1.5">
                    <span className={cn("font-medium capitalize", trade.side === "buy" ? "text-emerald-700" : "text-destructive")}>
                      {trade.side} <span className="font-normal text-muted-foreground">{Number(trade.units).toLocaleString("en-NG")} at {formatCurrency(Number(trade.price))}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
