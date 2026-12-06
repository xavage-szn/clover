/**
 * Risk score for a project or a farmer, 0 (safe) to 100 (risky).
 *
 * Four signals, each scored 0 to 100 and blended by weight:
 *  - Reviews (45%): low ratings are risky. No reviews yet counts as neutral (50).
 *  - Disputes (25%): each dispute adds 25 points, capped at 100.
 *  - Funding requests (20%): the share of decided requests that investors rejected.
 *  - Pool health (10%): how far the pool has fallen below the money raised.
 */

export type RiskInput = {
  ratings: number[];
  disputes: number;
  requestsApproved: number;
  requestsRejected: number;
  raised: number;
  poolValue: number;
};

export type RiskBreakdown = {
  score: number;
  level: "low" | "medium" | "high";
  parts: { label: string; weight: number; points: number; detail: string }[];
};

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function averageRating(ratings: number[]) {
  if (ratings.length === 0) return null;
  return ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
}

export function computeRisk(input: RiskInput): RiskBreakdown {
  const avg = averageRating(input.ratings);
  const reviewPoints = avg === null ? 50 : clamp(((5 - avg) / 4) * 100);

  const disputePoints = clamp(input.disputes * 25);

  const decided = input.requestsApproved + input.requestsRejected;
  const requestPoints = decided === 0 ? 0 : clamp((input.requestsRejected / decided) * 100);

  const poolPoints =
    input.raised > 0 && input.poolValue > 0 ? clamp((1 - input.poolValue / input.raised) * 100) : 0;

  const parts = [
    {
      label: "Reviews",
      weight: 0.45,
      points: reviewPoints,
      detail: avg === null ? "No reviews yet" : `${avg.toFixed(1)} of 5 from ${input.ratings.length}`,
    },
    {
      label: "Disputes",
      weight: 0.25,
      points: disputePoints,
      detail: `${input.disputes} raised`,
    },
    {
      label: "Funding requests",
      weight: 0.2,
      points: requestPoints,
      detail: decided === 0 ? "None decided yet" : `${input.requestsRejected} of ${decided} rejected`,
    },
    {
      label: "Pool health",
      weight: 0.1,
      points: poolPoints,
      detail: poolPoints === 0 ? "At or above money raised" : `${Math.round(poolPoints)}% below money raised`,
    },
  ];

  const score = Math.round(parts.reduce((sum, part) => sum + part.points * part.weight, 0));
  return { score, level: score < 35 ? "low" : score < 60 ? "medium" : "high", parts };
}

export const RISK_STYLES = {
  low: "bg-emerald-50 text-emerald-700 border-emerald-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  high: "bg-red-50 text-red-700 border-red-200",
} as const;
