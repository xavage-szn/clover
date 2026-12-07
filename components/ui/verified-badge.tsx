import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** The checkmark a company earns by paying for verification. */
export function VerifiedBadge({ className, label = false }: { className?: string; label?: boolean }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 align-middle text-emerald-600", className)}
      title="Verified company"
    >
      <BadgeCheck className="size-[1.1em] shrink-0 fill-emerald-500 text-white" aria-hidden />
      {label ? <span className="text-xs font-semibold">Verified</span> : <span className="sr-only">Verified company</span>}
    </span>
  );
}
