import { RISK_STYLES, type RiskBreakdown } from "@/lib/admin/risk";
import { cn } from "@/lib/utils";

/** The risk score as a coloured pill. The tooltip shows how it was worked out. */
export function RiskBadge({ risk }: { risk: RiskBreakdown }) {
  const title = risk.parts
    .map((part) => `${part.label} (${Math.round(part.weight * 100)}%): ${Math.round(part.points)} - ${part.detail}`)
    .join("\n");
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums",
        RISK_STYLES[risk.level]
      )}
    >
      {risk.score}
      <span className="font-medium capitalize">{risk.level}</span>
    </span>
  );
}
