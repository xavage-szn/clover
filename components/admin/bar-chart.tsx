import { cn } from "@/lib/utils";

export type BarPoint = { label: string; value: number };

/** A simple bar chart that renders on the server. The tallest bar fills the height. */
export function BarChart({
  data,
  format = (value: number) => String(value),
  className,
  barClassName = "bg-emerald-600",
}: {
  data: BarPoint[];
  format?: (value: number) => string;
  className?: string;
  barClassName?: string;
}) {
  const max = Math.max(1, ...data.map((point) => point.value));
  return (
    <div className={cn("flex h-40 items-end gap-1", className)} role="img" aria-label="Bar chart">
      {data.map((point, index) => (
        <div key={`${point.label}-${index}`} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
          <div
            className={cn("w-full rounded-t-sm transition-opacity group-hover:opacity-80", barClassName)}
            style={{ height: `${Math.max(point.value > 0 ? 3 : 0, (point.value / max) * 100)}%` }}
            title={`${point.label}: ${format(point.value)}`}
          />
          <span className="mt-1 truncate text-center text-[10px] text-muted-foreground">{point.label}</span>
        </div>
      ))}
    </div>
  );
}
