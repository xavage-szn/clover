import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PriceChart } from "@/components/trade/price-chart";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { requireAdminPage } from "@/lib/admin/guard";
import { PriceDrivers } from "@/components/trade/price-drivers";
import { loadChartEvents, loadCompanyByTicker, loadPrices, loadRecentTrades } from "@/lib/market-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { SellPanel } from "../sell-panel";

export const dynamic = "force-dynamic";

export default async function AdminShareDetailPage({ params }: { params: { ticker: string } }) {
  const admin = await requireAdminPage();
  const company = await loadCompanyByTicker(params.ticker);
  if (!company) notFound();

  const db = createAdminClient() as unknown as SupabaseClient;
  const [prices, chartEvents, trades, holding, fees] = await Promise.all([
    loadPrices(company.id),
    loadChartEvents(company.id),
    loadRecentTrades(company.id),
    db.from("company_holdings").select("units, dividends_received").eq("company_id", company.id).eq("user_id", admin.id).maybeSingle(),
    db.from("platform_fees").select("id, units, amount, created_at").eq("kind", "shares").eq("company_id", company.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const units = Number((holding.data as { units?: number } | null)?.units ?? 0);
  const dividends = Number((holding.data as { dividends_received?: number } | null)?.dividends_received ?? 0);
  const price = Number(company.price);
  const start = Number(company.initial_price ?? price);
  const change = start > 0 ? ((price - start) / start) * 100 : 0;
  const received = (fees.data ?? []) as { id: string; units: number; amount: number; created_at: string }[];

  const facts: [string, string][] = [
    ["Share price", formatCurrency(price)],
    ["Our shares", units.toLocaleString("en-NG")],
    ["Our value", formatCurrency(units * price)],
    ["Our stake", `${((units / Number(company.total_shares)) * 100).toFixed(2)}%`],
    ["Dividends earned", formatCurrency(dividends)],
    ["Company value", formatCurrency(price * Number(company.total_shares), { compact: true })],
  ];

  return (
    <div className="mx-auto w-full max-w-3xl pb-6">
      <AutoRefresh seconds={4} />
      <Link href="/admin/shares" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Shares we hold
      </Link>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            {company.ticker} · {company.status}
            {company.verified ? " · verified" : ""}
          </p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">{company.name}</h1>
        </div>
        <p className={cn("shrink-0 text-sm font-semibold tabular-nums", change >= 0 ? "text-emerald-700" : "text-destructive")}>
          {change >= 0 ? "+" : ""}
          {change.toFixed(1)}%
        </p>
      </div>
      {company.description ? <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{company.description}</p> : null}

      <dl className="mt-5 grid grid-cols-2 border-y border-black/10 sm:grid-cols-3">
        {facts.map(([label, value], index) => (
          <div key={label} className={cn("py-3.5", index % 2 === 1 && "border-l border-black/10 pl-4", index % 3 !== 0 && "sm:border-l sm:border-black/10 sm:pl-4", index % 3 === 0 && index % 2 === 0 && "sm:border-l-0 sm:pl-0")}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 truncate font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6">
        <PriceChart points={prices} events={chartEvents} totalShares={Number(company.total_shares)} />
        <PriceDrivers className="mt-6" points={prices} events={chartEvents} limit={6} />
      </div>

      {units >= 1 && String(company.status) === "live" ? (
        <section className="mt-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Turn these shares into cash</h2>
          <SellPanel ticker={company.ticker} held={Math.floor(units)} price={price} />
        </section>
      ) : null}

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">How we got these shares</h2>
      {received.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No share fees from this company yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
          {received.map((fee) => (
            <li key={fee.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span>
                {Number(fee.units).toLocaleString("en-NG")} shares <span className="text-muted-foreground">· {formatDateTime(fee.created_at)}</span>
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(Number(fee.amount))}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Recent trades</h2>
      {trades.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No trades yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
          {trades.map((trade) => (
            <li key={trade.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className={cn("font-medium capitalize", trade.side === "buy" ? "text-emerald-700" : "text-destructive")}>
                {trade.side} <span className="font-normal text-muted-foreground">{Number(trade.units).toLocaleString("en-NG")} at {formatCurrency(Number(trade.price))}</span>
              </span>
              <span className="text-xs text-muted-foreground">{formatDateTime(trade.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
