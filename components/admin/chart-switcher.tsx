"use client";

import * as React from "react";
import { BarChart, type BarPoint } from "@/components/admin/bar-chart";
import { cn } from "@/lib/utils";

export type ChartSpec = {
  id: string;
  label: string;
  caption: string;
  points: BarPoint[];
  barClassName?: string;
  /** Formats values as money when true. */
  money?: boolean;
};

const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

/** One chart at a time, so every chart fits on the screen. Pick which with the chips. */
export function ChartSwitcher({ charts }: { charts: ChartSpec[] }) {
  const [active, setActive] = React.useState(charts[0]?.id);
  const chart = charts.find((item) => item.id === active) ?? charts[0];
  if (!chart) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar flex shrink-0 gap-5 overflow-x-auto border-b border-black/10">
        {charts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActive(item.id)}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 py-2.5 text-sm font-medium transition-colors",
              item.id === chart.id ? "border-emerald-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mt-3 shrink-0 text-xs text-muted-foreground">{chart.caption}</p>
      <div className="mt-3 min-h-0 flex-1">
        <BarChart
          data={chart.points}
          className="h-full"
          barClassName={chart.barClassName}
          format={(value) => (chart.money ? `₦${compact.format(value)}` : compact.format(value))}
        />
      </div>
    </div>
  );
}
