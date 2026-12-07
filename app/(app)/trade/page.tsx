import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, CandlestickChart } from "lucide-react";
import { AutoRefresh } from "@/components/trade/auto-refresh";
import { Sparkline } from "@/components/trade/sparkline";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { loadMarket } from "@/lib/market-data";
import { getProfile } from "@/lib/supabase/server";
import { cn, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Trade" };

export default async function TradePage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/trade");
  if (profile.role === "admin") redirect("/admin");

  const market = await loadMarket(profile.id);
  const live = market.filter((row) => row.status === "live");
  const mine = live.filter((row) => row.holdingUnits > 0);
  const portfolioValue = mine.reduce((sum, row) => sum + row.holdingUnits * Number(row.price), 0);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <AutoRefresh seconds={6} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trade</h1>
          <p className="mt-1 text-sm text-muted-foreground">Buy and sell shares of companies on Clover, priced live.</p>
        </div>
        {profile.role === "farmer" ? (
          <Button asChild variant="outline" className="bg-white">
            <Link href="/companies">
              <Building2 />
              My companies
            </Link>
          </Button>
        ) : null}
      </header>

      {mine.length > 0 ? (
        <section className="mt-6" aria-label="Your holdings">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Your holdings</h2>
            <p className="text-sm font-semibold tabular-nums">{formatCurrency(portfolioValue)}</p>
          </div>
          <ul className="mt-2 divide-y divide-black/10 border-y border-black/10">
            {mine.map((row) => (
              <li key={row.id}>
                <Link href={`/trade/${row.ticker}`} className="flex items-center justify-between gap-3 py-3 hover:bg-white/30">
                  <div>
                    <p className="font-semibold">{row.ticker}</p>
                    <p className="text-xs text-muted-foreground">{row.holdingUnits.toLocaleString("en-NG")} shares</p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatCurrency(row.holdingUnits * Number(row.price))}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8" aria-label="Market">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Market</h2>
        {market.length === 0 ? (
          <EmptyState
            icon={CandlestickChart}
            title="No companies yet"
            description="Companies appear here once a business registers and goes live."
            className="mt-3"
          />
        ) : (
          <ul className="mt-2 divide-y divide-black/10 border-y border-black/10">
            {market.map((row) => (
              <li key={row.id}>
                <Link href={`/trade/${row.ticker}`} className="flex items-center gap-3 py-4 transition-colors hover:bg-white/30">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">
                      {row.ticker}
                      {row.verified ? <VerifiedBadge /> : null}
                      {row.status !== "live" ? <StatusBadge status={row.status} /> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{row.name}</p>
                  </div>
                  <Sparkline values={row.spark} up={row.change >= 0} />
                  <div className="w-28 text-right">
                    <p className="font-semibold tabular-nums">{formatCurrency(row.price)}</p>
                    <p className={cn("text-xs font-medium tabular-nums", row.change >= 0 ? "text-emerald-700" : "text-red-700")}>
                      {row.change >= 0 ? "+" : ""}
                      {row.change.toFixed(2)}%
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
