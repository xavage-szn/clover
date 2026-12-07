import { Badge, type BadgeProps } from "@/components/ui/badge";
import type {
  DisbursementStatus,
  DisputeStatus,
  KycStatus,
  ListingStatus,
  TransactionStatus,
} from "@/lib/types";

const styles: Record<string, BadgeProps["variant"]> = {
  not_started: "secondary",
  pending: "warning",
  verified: "success",
  rejected: "destructive",
  draft: "secondary",
  pending_review: "warning",
  active: "success",
  funded: "default",
  in_progress: "default",
  matured: "success",
  closed: "secondary",
  approved: "success",
  disbursed: "default",
  failed: "destructive",
  completed: "success",
  open: "warning",
  under_review: "warning",
  resolved: "success",
  cancelled: "secondary",
  overdue: "destructive",
  repaid: "success",
  live: "success",
  registered: "warning",
  queued: "warning",
};

export function StatusBadge({
  status,
  className,
}: {
  status:
    | KycStatus
    | ListingStatus
    | DisbursementStatus
    | DisputeStatus
    | TransactionStatus
    | string;
  className?: string;
}) {
  return (
    <Badge variant={styles[status] ?? "secondary"} className={className}>
      {status.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())}
    </Badge>
  );
}
