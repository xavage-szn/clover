import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { projectStage, STAGE_LABEL, type StageKey } from "@/lib/lifecycle";
import type { Listing } from "@/lib/types";

const VARIANT: Record<Exclude<StageKey, "closed">, "outline" | "default" | "warning" | "success"> = {
  investment: "outline",
  progress: "default",
  settlement: "warning",
  settled: "success",
};

/** Shows which stage a project is in. Drafts, reviews and rejected listings keep their own status label. */
export function StageBadge({
  listing,
  className,
}: {
  listing: Pick<Listing, "status"> &
    Partial<Pick<Listing, "matures_at" | "settlement_started_at" | "settlement_ends_at" | "funding_model" | "company_id">>;
  className?: string;
}) {
  const stage = projectStage(listing);
  if (stage === "closed") return <StatusBadge status={listing.status} className={className} />;
  const label = listing.company_id && stage === "investment" ? "Open offering" : STAGE_LABEL[stage];
  return (
    <Badge variant={VARIANT[stage]} className={className}>
      {label}
    </Badge>
  );
}
