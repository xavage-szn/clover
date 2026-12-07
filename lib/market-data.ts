import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Company, CompanyHolding, CompanyPricePoint, CompanyTrade } from "@/lib/types";

export type MarketRow = Company & {
  /** Percent move over the last hour (or since the first price when younger). */
  change: number;
  spark: number[];
  holdingUnits: number;
};

const HOUR = 3_600_000;

function db() {
  return createClient() as unknown as SupabaseClient;
}

/** Every company with its recent price move, for the market list. */
export async function loadMarket(userId: string | null): Promise<MarketRow[]> {
  const supabase = db();
  // Companies whose queue wait is over are listed the first time anyone looks at the market.
  await supabase.rpc("release_due_companies");
  const { data } = await supabase.from("companies").select("*").not("status", "in", "(suspended,rejected)").order("created_at", { ascending: true });
  const companies = (data ?? []) as unknown as Company[];
  if (companies.length === 0) return [];

  const since = new Date(Date.now() - HOUR).toISOString();
  const [{ data: points }, { data: holdings }] = await Promise.all([
    supabase
      .from("company_prices")
      .select("company_id, price, created_at")
      .in("company_id", companies.map((company) => company.id))
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .limit(8000),
    userId
      ? supabase.from("company_holdings").select("company_id, units").eq("user_id", userId)
      : Promise.resolve({ data: [] }),
  ]);
  const byCompany = new Map<string, number[]>();
  for (const point of (points ?? []) as unknown as Pick<CompanyPricePoint, "company_id" | "price">[]) {
    const list = byCompany.get(point.company_id) ?? [];
    list.push(Number(point.price));
    byCompany.set(point.company_id, list);
  }
  const held = new Map(((holdings ?? []) as unknown as Pick<CompanyHolding, "company_id" | "units">[]).map((row) => [row.company_id, Number(row.units)]));

  const rows = companies.map((company) => {
    const series = byCompany.get(company.id) ?? [Number(company.price)];
    const base = series[0] ?? Number(company.initial_price);
    const last = Number(company.price);
    const step = Math.max(1, Math.floor(series.length / 30));
    return {
      ...company,
      price: last,
      change: base > 0 ? ((last - base) / base) * 100 : 0,
      spark: series.filter((_, index) => index % step === 0).slice(-30),
      holdingUnits: held.get(company.id) ?? 0,
    };
  });
  // Verified companies rank first. The rest keep the order they registered in.
  return rows.sort(
    (a, b) =>
      Number(b.verified) - Number(a.verified) || Number(b.status === "live") - Number(a.status === "live")
  );
}

export async function loadCompanyByTicker(ticker: string) {
  await db().rpc("release_due_companies");
  const { data } = await db().from("companies").select("*").eq("ticker", ticker.toUpperCase()).maybeSingle();
  return (data ?? null) as unknown as Company | null;
}

/** Price history, newest points last. Older points are thinned so the chart stays light. */
export async function loadPrices(companyId: string) {
  const { data } = await db()
    .from("company_prices")
    .select("price, volume, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(1500);
  const rows = ((data ?? []) as unknown as Pick<CompanyPricePoint, "price" | "volume" | "created_at">[]).reverse();
  return rows.map((row) => ({ price: Number(row.price), volume: Number(row.volume), at: row.created_at }));
}

/** Profit and loss reports for a company, newest first, as the chart needs them. */
export async function loadChartEvents(companyId: string) {
  const { data } = await db()
    .from("company_events")
    .select("kind, amount, note, created_at")
    .eq("company_id", companyId)
    .in("kind", ["profit", "loss"])
    .order("created_at", { ascending: false })
    .limit(150);
  return ((data ?? []) as unknown as { kind: string; amount: number | null; note: string; created_at: string }[]).map((row) => ({
    kind: row.kind,
    amount: row.amount === null ? null : Number(row.amount),
    note: row.note,
    at: row.created_at,
  }));
}

export async function loadRecentTrades(companyId: string) {
  const { data } = await db()
    .from("company_trades")
    .select("id, side, kind, units, price, amount, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(14);
  return (data ?? []) as unknown as Pick<CompanyTrade, "id" | "side" | "kind" | "units" | "price" | "amount" | "created_at">[];
}
