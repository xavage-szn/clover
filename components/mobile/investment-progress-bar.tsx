import { cn } from "@/lib/utils";

export function InvestmentProgressBar({
  value,
  className,
  showLabel = true,
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="relative h-3.5 w-full overflow-hidden rounded-full progress-stripes shadow-inner">
        <div
          className="h-full rounded-full progress-fill shadow-[0_2px_10px_rgba(16,185,129,0.45)] transition-all duration-700"
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel ? (
        <div className="flex justify-end text-xs font-semibold text-brand">{Math.round(clamped)}%</div>
      ) : null}
    </div>
  );
}
