import { cn } from "@/lib/utils";

export type Metric = { label: string; value: string; sub?: string; tone?: "up" | "down" };

/** One line of metrics. Swipe or scroll sideways to see the rest. */
export function MetricStrip({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="relative -mx-4 sm:mx-0">
      <ul
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:px-0"
        aria-label="Key figures. Scroll sideways for more."
      >
        {metrics.map((metric) => (
          <li
            key={metric.label}
            className="min-w-[8.5rem] shrink-0 snap-start rounded-2xl border border-black/5 bg-white/85 px-4 py-3 shadow-sm"
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{metric.label}</p>
            <p
              className={cn(
                "mt-1 text-lg font-semibold tabular-nums tracking-tight",
                metric.tone === "up" && "text-emerald-700",
                metric.tone === "down" && "text-red-700"
              )}
            >
              {metric.value}
            </p>
            {metric.sub ? <p className="mt-0.5 text-[11px] text-muted-foreground">{metric.sub}</p> : null}
          </li>
        ))}
      </ul>
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#eef9f2] to-transparent sm:hidden" aria-hidden />
    </div>
  );
}
