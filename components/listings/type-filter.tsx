"use client";

import { cn } from "@/lib/utils";
import { isNewListing } from "@/lib/listing-meta";

export type TypeFilterValue = "all" | "new" | "fixed_gain" | "equity" | "shares";

export const TYPE_FILTERS: { value: TypeFilterValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "fixed_gain", label: "Loans" },
  { value: "equity", label: "Equity" },
  { value: "shares", label: "Shares" },
];

type Filterable = { funding_model: string; created_at: string };

/** "New" keeps the most recent listings and puts the newest first. Other chips filter by funding type. */
export function applyTypeFilter<T extends Filterable>(items: T[], filter: TypeFilterValue): T[] {
  if (filter === "all") return items;
  if (filter === "new") {
    return items
      .filter((item) => isNewListing(item.created_at))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }
  return items.filter((item) => item.funding_model === filter);
}

export function TypeFilterChips({
  value,
  onChange,
  items,
  className,
}: {
  value: TypeFilterValue;
  onChange: (value: TypeFilterValue) => void;
  items?: Filterable[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="tablist" aria-label="Investment type">
      {TYPE_FILTERS.map((filter) => {
        const count = items ? applyTypeFilter(items, filter.value).length : null;
        const active = value === filter.value;
        return (
          <button
            key={filter.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(filter.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              active
                ? "border-emerald-700 bg-emerald-700 text-white"
                : "border-black/10 bg-white/80 text-foreground hover:bg-white"
            )}
          >
            {filter.label}
            {count !== null ? (
              <span className={cn("text-xs tabular-nums", active ? "text-white/80" : "text-muted-foreground")}>{count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
