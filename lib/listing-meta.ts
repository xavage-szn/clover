import type { FundingModel, Listing } from "@/lib/types";

export const FUNDING_LABEL: Record<FundingModel, string> = {
  shares: "Shares",
  equity: "Equity",
  fixed_gain: "Loan",
};

export function fundingLabel(model: FundingModel, companyId?: string | null) {
  if (model === "shares" && companyId) return "Company shares";
  return FUNDING_LABEL[model] ?? "Equity";
}

/** The headline return of a listing, in the words investors expect for its funding type. */
export function returnLabel(
  listing: Pick<Listing, "funding_model" | "equity_offered" | "fixed_gain_rate" | "share_price" | "dividend_ratio"> & {
    company_id?: string | null;
  }
) {
  if (listing.funding_model === "shares" && listing.company_id) {
    return `${listing.share_price ? `₦${Number(listing.share_price).toLocaleString("en-NG")} a share` : "Company shares"}, dividends and growth`;
  }
  if (listing.funding_model === "shares") {
    return `Dividends on ${Math.round(Number(listing.dividend_ratio) * 100)}% of profit`;
  }
  if (listing.funding_model === "equity") {
    return listing.equity_offered ? `${listing.equity_offered}% stake for sale` : "Equity stake";
  }
  return listing.fixed_gain_rate ? `Loan asking ${listing.fixed_gain_rate}% interest` : "Loan";
}

/** Statuses where the raise is complete and the project is running or finished. */
export const RUNNING_STATUSES = ["in_progress", "matured"] as const;

export function isRunning(status: string) {
  return status === "in_progress" || status === "matured";
}

/** Listed in the last few minutes. Used for the "New" filter and badge. */
export function isNewListing(createdAt: string, minutes = 20) {
  return Date.now() - new Date(createdAt).getTime() < minutes * 60_000;
}
