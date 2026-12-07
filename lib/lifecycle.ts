import type { Listing } from "@/lib/types";

/**
 * The life of a project: Investment, In progress (the DAO is live), Matured, Settlement, Settled.
 * Matured is the moment the agreement ends and settlement opens, so it shows as a milestone between
 * In progress and Settlement.
 */
export type StageKey = "investment" | "progress" | "settlement" | "settled" | "closed";

type StageListing = Pick<Listing, "status"> &
  Partial<Pick<Listing, "matures_at" | "settlement_started_at" | "settlement_ends_at" | "funding_model" | "company_id">>;

export const STAGE_STEPS = [
  { key: "investment", label: "Investment", hint: "Investors fund the project." },
  { key: "progress", label: "In progress", hint: "The agreement runs. The DAO is live and value moves." },
  { key: "matured", label: "Matured", hint: "The agreement ends." },
  { key: "settlement", label: "Settlement", hint: "The business reconciles. Investors are paid in order." },
  { key: "settled", label: "Settled", hint: "Everyone has been settled." },
] as const;

export function projectStage(listing: StageListing, now = Date.now()): StageKey {
  if (listing.status === "matured") return "settled";
  if (listing.status === "active") return "investment";
  if (listing.status === "in_progress") {
    // Loans are repaid on their own schedules, so they never have a settlement window.
    if (listing.funding_model === "fixed_gain") return "progress";
    const matured = listing.settlement_started_at || (listing.matures_at && now >= new Date(listing.matures_at).getTime());
    return matured ? "settlement" : "progress";
  }
  if (listing.status === "funded") return "progress";
  return "closed";
}

export const STAGE_LABEL: Record<StageKey, string> = {
  investment: "Investment",
  progress: "In progress",
  settlement: "Settlement",
  settled: "Settled",
  closed: "Closed",
};

/** Index of the step the project is on in STAGE_STEPS. Matured counts as passed once settlement opens. */
export function stageIndex(stage: StageKey): number {
  switch (stage) {
    case "investment":
      return 0;
    case "progress":
      return 1;
    case "settlement":
      return 3;
    case "settled":
      return 4;
    default:
      return -1;
  }
}
