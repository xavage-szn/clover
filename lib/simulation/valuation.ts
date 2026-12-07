import type { Investment, Listing } from "@/lib/types";

type PoolListing = Pick<
  Listing,
  | "funding_model" | "pool_value" | "units_sold" | "fixed_gain_rate" | "funded_at" | "matures_at" | "status" | "share_price"
  | "amount_raised" | "amount_requested" | "equity_offered"
>;

/** The stake an equity investment bought: the agreed stake, or the proportional one for older records. */
export function stakeOf(
  listing: Pick<Listing, "amount_requested" | "equity_offered">,
  investment: Pick<Investment, "amount" | "stake_pct">
) {
  if (investment.stake_pct !== null && investment.stake_pct !== undefined) return Number(investment.stake_pct);
  const ask = Number(listing.amount_requested);
  return ask > 0 ? (Number(investment.amount) / ask) * Number(listing.equity_offered ?? 0) : 0;
}

/** What an equity investor is owed at completion: their money plus the stake percentage of it. */
export function equityTarget(
  listing: Pick<Listing, "amount_requested" | "equity_offered">,
  investment: Pick<Investment, "amount" | "stake_pct">
) {
  return Number(investment.amount) * (1 + stakeOf(listing, investment) / 100);
}

/** Pool health: below 1 after spending, above 1 after profit. */
export function poolHealth(listing: Pick<Listing, "pool_value" | "amount_raised">) {
  const raised = Number(listing.amount_raised);
  return raised > 0 ? Math.max(0, Number(listing.pool_value)) / raised : 1;
}

/** Value of one unit (a share, or an equity slice) right now. */
export function navPerUnit(listing: Pick<Listing, "pool_value" | "units_sold" | "share_price">) {
  const sold = Number(listing.units_sold);
  if (sold <= 0) return Number(listing.share_price);
  return Number(listing.pool_value) / sold;
}

/** What a holding is worth now. Loans accrue their fixed gain over the project runtime. */
export function holdingValue(
  listing: PoolListing,
  investment: Pick<Investment, "amount" | "units" | "status" | "settled_amount" | "stake_pct">,
  now = Date.now()
) {
  if (investment.status === "completed") return Number(investment.settled_amount ?? 0);
  if (investment.status === "cancelled") return 0;
  const amount = Number(investment.amount);

  if (listing.funding_model === "fixed_gain") {
    if (listing.status !== "in_progress" || !listing.funded_at || !listing.matures_at) return amount;
    const start = new Date(listing.funded_at).getTime();
    const end = new Date(listing.matures_at).getTime();
    const progress = end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
    return amount * (1 + (Number(listing.fixed_gain_rate ?? 0) / 100) * progress);
  }

  if (listing.status === "active") return amount;

  if (listing.funding_model === "equity") {
    // The agreed return builds up over the project, and the pool's health scales it up or down.
    const progress = runtimeProgress(listing, now);
    return amount * (1 + (stakeOf(listing, investment) / 100) * progress) * poolHealth(listing);
  }
  return Number(investment.units) * navPerUnit(listing);
}

export function profitLoss(value: number, invested: number) {
  const delta = value - invested;
  return { delta, pct: invested > 0 ? (delta / invested) * 100 : 0 };
}

export function signed(value: number) {
  return `${value >= 0 ? "+" : "-"}${Math.abs(value).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
}

/** Share of the project's life that has passed, 0 to 1. */
export function runtimeProgress(listing: Pick<Listing, "funded_at" | "matures_at">, now = Date.now()) {
  if (!listing.funded_at || !listing.matures_at) return 0;
  const start = new Date(listing.funded_at).getTime();
  const end = new Date(listing.matures_at).getTime();
  return end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
}

/** What an investor is owed when settlement closes: the agreed return, or their share of the pool. */
export function settlementOwed(
  listing: PoolListing,
  investment: Pick<Investment, "amount" | "units" | "stake_pct">
) {
  if (listing.funding_model === "fixed_gain") return Number(investment.amount) * (1 + Number(listing.fixed_gain_rate ?? 0) / 100);
  if (listing.funding_model === "equity") return equityTarget(listing, investment);
  return Number(investment.units) * navPerUnit(listing);
}
