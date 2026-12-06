import type { Investment, Listing } from "@/lib/types";

type PoolListing = Pick<
  Listing,
  "funding_model" | "pool_value" | "units_sold" | "fixed_gain_rate" | "funded_at" | "matures_at" | "status" | "share_price"
>;

/** Value of one unit (a share, or an equity slice) right now. */
export function navPerUnit(listing: Pick<Listing, "pool_value" | "units_sold" | "share_price">) {
  const sold = Number(listing.units_sold);
  if (sold <= 0) return Number(listing.share_price);
  return Number(listing.pool_value) / sold;
}

/** What a holding is worth now. Loans accrue their fixed gain over the project runtime. */
export function holdingValue(
  listing: PoolListing,
  investment: Pick<Investment, "amount" | "units" | "status" | "settled_amount">,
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
