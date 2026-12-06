"use client";

import { DonutChart, type DonutSlice } from "./donut-chart";
import { formatCurrency } from "@/lib/utils";

type Props = {
  money: { available: number; negotiating: number; held: number };
  breakdown: { title: string; caption: string; slices: { label: string; value: number }[] };
  offers: { pending: number; countered: number; accepted: number; rejected: number };
};

const PALETTE = ["#10b981", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#84cc16"];

/** Three donut charts: where the money sits, where it was put to work, and how offers are going. */
export function PortfolioAnalytics({ money, breakdown, offers }: Props) {
  const moneyTotal = money.available + money.negotiating + money.held;
  const moneySlices: DonutSlice[] = [
    { label: "Available", value: money.available, color: "#10b981", display: formatCurrency(money.available, { compact: true }) },
    { label: "In negotiation", value: money.negotiating, color: "#f59e0b", display: formatCurrency(money.negotiating, { compact: true }) },
    { label: "Invested and held", value: money.held, color: "#0ea5e9", display: formatCurrency(money.held, { compact: true }) },
  ];

  const sorted = [...breakdown.slices].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((sum, slice) => sum + slice.value, 0);
  const breakdownSlices: DonutSlice[] = [
    ...top.map((slice, index) => ({
      label: slice.label,
      value: slice.value,
      color: PALETTE[index % PALETTE.length],
      display: formatCurrency(slice.value, { compact: true }),
    })),
    ...(rest > 0
      ? [{ label: "Other", value: rest, color: "#94a3b8", display: formatCurrency(rest, { compact: true }) }]
      : []),
  ];
  const breakdownTotal = sorted.reduce((sum, slice) => sum + slice.value, 0);

  const offerTotal = offers.pending + offers.countered + offers.accepted + offers.rejected;
  const offerSlices: DonutSlice[] = [
    { label: "Pending", value: offers.pending, color: "#f59e0b" },
    { label: "Countered", value: offers.countered, color: "#8b5cf6" },
    { label: "Accepted", value: offers.accepted, color: "#10b981" },
    { label: "Rejected", value: offers.rejected, color: "#ef4444" },
  ];

  return (
    <div className="grid gap-x-10 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
      <DonutChart
        title="Where your money is"
        caption="Share of your total balance"
        slices={moneySlices}
        centerValue={formatCurrency(moneyTotal, { compact: true })}
        centerLabel="Total"
      />
      <DonutChart
        title={breakdown.title}
        caption={breakdown.caption}
        slices={breakdownSlices}
        centerValue={formatCurrency(breakdownTotal, { compact: true })}
        centerLabel="Total"
      />
      <DonutChart
        title="Offer outcomes"
        caption="Every offer you are part of"
        slices={offerSlices}
        centerValue={String(offerTotal)}
        centerLabel={offerTotal === 1 ? "Offer" : "Offers"}
      />
    </div>
  );
}
