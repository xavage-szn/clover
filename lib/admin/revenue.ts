import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export type FeeKind = "deposit" | "withdrawal" | "listing" | "settlement" | "loan" | "shares";

export const FEE_STREAMS: { kind: FeeKind; label: string; where: string; setting: string; fallback: number }[] = [
  { kind: "deposit", label: "Deposits", where: "Taken from every wallet deposit", setting: "fee_deposit_pct", fallback: 0.5 },
  { kind: "withdrawal", label: "Withdrawals", where: "Taken from every withdrawal", setting: "fee_withdrawal_pct", fallback: 1.5 },
  { kind: "listing", label: "Listing fee", where: "The markup on equity raises, taken when the raise closes", setting: "fee_listing_pct", fallback: 10 },
  { kind: "settlement", label: "Settlement", where: "Taken from what each party receives when a project settles", setting: "fee_settlement_pct", fallback: 10 },
  { kind: "loan", label: "Loans", where: "Taken from what the borrower receives", setting: "fee_loan_pct", fallback: 1.5 },
  { kind: "shares", label: "Company shares", where: "Kept as shares when a company offers some for sale", setting: "fee_shares_pct", fallback: 1.8 },
];

export type StreamTotals = { total: number; day: number; count: number; units: number };

export type PlatformOverview = {
  ready: boolean;
  treasuryBalance: number;
  escrowTotal: number;
  availableTotal: number;
  raisingTotal: number;
  poolsTotal: number;
  loansOutstanding: number;
  revenue: Record<FeeKind, StreamTotals>;
  rates: Record<FeeKind, number>;
};

const empty = (): StreamTotals => ({ total: 0, day: 0, count: 0, units: 0 });

/** Money held on the platform and revenue by stream. `ready` is false until the fees migration has run. */
export async function loadPlatformOverview(): Promise<PlatformOverview> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const [overview, settings] = await Promise.all([
    db.rpc("platform_overview"),
    db.from("platform_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  const raw = (overview.data ?? {}) as Record<string, any>;
  const rates = {} as Record<FeeKind, number>;
  const revenue = {} as Record<FeeKind, StreamTotals>;
  for (const stream of FEE_STREAMS) {
    const value = (settings.data as Record<string, unknown> | null)?.[stream.setting];
    rates[stream.kind] = value === undefined || value === null ? stream.fallback : Number(value);
    const row = raw.revenue?.[stream.kind];
    revenue[stream.kind] = row
      ? { total: Number(row.total ?? 0), day: Number(row.day ?? 0), count: Number(row.count ?? 0), units: Number(row.units ?? 0) }
      : empty();
  }

  return {
    ready: !overview.error,
    treasuryBalance: Number(raw.treasury_balance ?? 0),
    escrowTotal: Number(raw.escrow_total ?? 0),
    availableTotal: Number(raw.available_total ?? 0),
    raisingTotal: Number(raw.raising_total ?? 0),
    poolsTotal: Number(raw.pools_total ?? 0),
    loansOutstanding: Number(raw.loans_outstanding ?? 0),
    revenue,
    rates,
  };
}
