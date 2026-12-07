import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, FileText } from "lucide-react";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { OrderPanel } from "@/components/trade/order-panel";
import { OwnerPanel } from "@/components/trade/owner-panel";
import { PriceChart } from "@/components/trade/price-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { PriceDrivers } from "@/components/trade/price-drivers";
import { loadChartEvents, loadCompanyByTicker, loadPrices, loadRecentTrades } from "@/lib/market-data";
import { createClient, getProfile } from "@/lib/supabase/server";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import type { CompanyEvent, CompanyHolding } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { ticker: string } }): Promise<Metadata> {
  return { title: `${params.ticker.toUpperCase()} · Trade` };
}

export default async function CompanyTradePage({ params }: { params: { ticker: string } }) {
  const profile = await getProfile();
  if (!profile) redirect(`/signin?next=/trade/${params.ticker}`);
  if (profile.role === "admin") redirect("/admin");

  const company = await loadCompanyByTicker(params.ticker);
  if (!company) notFound();

  const supabase = createClient() as unknown as SupabaseClient;
  const [prices, chartEvents, trades, holdingResult, walletResult, eventsResult, offeringResult, contractsResult] = await Promise.all([
    loadPrices(company.id),
    loadChartEvents(company.id),
    loadRecentTrades(company.id),
    supabase.from("company_holdings").select("*").eq("company_id", company.id).eq("user_id", profile.id).maybeSingle(),
    supabase.from("wallets").select("balance").eq("user_id", profile.id).maybeSingle(),
    supabase.from("company_events").select("*").eq("company_id", company.id).order("created_at", { ascending: false }).limit(8),
    supabase.from("listings").select("id").eq("company_id", company.id).eq("status", "active").maybeSingle(),
    supabase
      .from("contracts")
      .select("id, kind, created_at")
      .eq("company_id", company.id)
      .or(`investor_id.eq.${profile.id},counterparty_id.eq.${profile.id}`)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const holding = (holdingResult.data ?? null) as CompanyHolding | null;
  const held = Number(holding?.units ?? 0);
  const balance = Number((walletResult.data as { balance?: number } | null)?.balance ?? 0);
  const events = (eventsResult.data ?? []) as unknown as CompanyEvent[];
  const offeringId = (offeringResult.data as { id: string } | null)?.id ?? null;
  const latestContract = ((contractsResult.data ?? []) as { id: string }[])[0]?.id ?? null;
  const isOwner = profile.id === company.owner_id;
  const { data: settings } = await supabase.from("platform_settings").select("verification_fee").eq("id", 1).maybeSingle();
  const verificationFee = Number((settings as { verification_fee?: number } | null)?.verification_fee ?? 50000);

  const price = Number(company.price);
  const marketCap = price * Number(company.total_shares);
  const value = held * price;
  const cost = Number(holding?.cost_basis ?? 0);
  const pl = value - cost;
  const first = prices[0]?.price ?? Number(company.initial_price);
  const sinceListing = first > 0 ? ((price - first) / first) * 100 : 0;

  const stats = [
    { label: "Market cap", value: formatCurrency(marketCap, { compact: true }) },
    { label: "Shares issued", value: Number(company.total_shares).toLocaleString("en-NG") },
    { label: "On the market", value: Math.floor(Number(company.market_units)).toLocaleString("en-NG") },
    { label: "Reinvested", value: formatCurrency(Number(company.treasury), { compact: true }) },
    { label: "Dividends paid", value: formatCurrency(Number(company.dividends_total), { compact: true }) },
    { label: "Since start", value: `${sinceListing >= 0 ? "+" : ""}${sinceListing.toFixed(1)}%` },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <AutoRefresh seconds={5} />
      <Link href="/trade" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Market
      </Link>

      <header className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {company.name} <span className="text-muted-foreground">· {company.ticker}</span>
          {company.verified ? <VerifiedBadge label className="ml-2 text-base" /> : null}
        </h1>
        <StatusBadge status={company.status} />
        <Badge variant="secondary">{company.sector}</Badge>
      </header>
      {company.description ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{company.description}</p> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card className="">
            <CardContent className="pt-6">
              <PriceChart points={prices} events={chartEvents} totalShares={Number(company.total_shares)} />
            </CardContent>
          </Card>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Company figures">
            {stats.map((stat) => (
              <li key={stat.label} className="rounded-2xl border border-black/5 bg-white/80 px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{stat.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{stat.value}</p>
              </li>
            ))}
          </ul>

          <PriceDrivers points={prices} events={chartEvents} limit={8} />

          <div className="grid gap-6 md:grid-cols-2">
            <section aria-label="Recent trades">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Recent trades</h2>
              {trades.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No trades yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-black/10 border-y border-black/10 text-sm">
                  {trades.map((trade) => (
                    <li key={trade.id} className="flex items-center justify-between gap-3 py-2">
                      <span className={cn("w-10 text-xs font-semibold uppercase", trade.side === "buy" ? "text-emerald-700" : "text-red-700")}>
                        {trade.side}
                      </span>
                      <span className="flex-1 tabular-nums">{Number(trade.units).toLocaleString("en-NG")}</span>
                      <span className="tabular-nums">{formatCurrency(trade.price)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-label="Company news">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Company news</h2>
              {events.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Nothing yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-black/10 border-y border-black/10 text-sm">
                  {events.map((event) => (
                    <li key={event.id} className="py-2">
                      <p>{event.note}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(event.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        <aside className="space-y-6">
          <Card className="">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Trade {company.ticker}</CardTitle>
            </CardHeader>
            <CardContent>
              <OrderPanel
                companyId={company.id}
                ticker={company.ticker}
                price={price}
                totalShares={Number(company.total_shares)}
                marketUnits={Number(company.market_units)}
                held={held}
                balance={balance}
                canTrade={company.status === "live"}
                reason={company.status === "live" ? undefined : "Trading opens when the company goes live."}
              />
            </CardContent>
          </Card>

          {held > 0 ? (
            <Card className="">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Your position</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Shares</span><span className="tabular-nums">{held.toLocaleString("en-NG")}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Value</span><span className="tabular-nums">{formatCurrency(value)}</span></div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Profit or loss</span>
                  <span className={cn("tabular-nums font-medium", pl >= 0 ? "text-emerald-700" : "text-red-700")}>
                    {pl >= 0 ? "+" : ""}
                    {formatCurrency(pl)}
                  </span>
                </div>
                <div className="flex justify-between"><span className="text-muted-foreground">Dividends earned</span><span className="tabular-nums">{formatCurrency(Number(holding?.dividends_received ?? 0))}</span></div>
              </CardContent>
            </Card>
          ) : null}

          {isOwner ? (
            <Card className="">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Your company</CardTitle>
              </CardHeader>
              <CardContent>
                <OwnerPanel
                  companyId={company.id}
                  status={company.status}
                  price={price}
                  freeUnits={held}
                  offeringId={offeringId}
                  verified={company.verified}
                  verificationFee={verificationFee}
                  releaseAt={company.queue_release_at}
                  balance={balance}
                />
              </CardContent>
            </Card>
          ) : null}

          {latestContract ? (
            <Link href={`/contracts/${latestContract}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
              <FileText className="size-4" />
              View your contract
            </Link>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
