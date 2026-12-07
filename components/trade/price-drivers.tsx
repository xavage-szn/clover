import { cn, formatCurrency } from "@/lib/utils";

type Point = { price: number; volume: number; at: string };
type Event = { kind: string; amount: number | null; note: string; at: string };

/**
 * The last price moves, each traced to what caused it: a trade of so many shares, or a profit or loss the
 * company reported. Every figure is the difference between two real price points, so it can be checked.
 */
export function PriceDrivers({ points, events, limit = 8, className }: { points: Point[]; events: Event[]; limit?: number; className?: string }) {
  const rows = points
    .map((point, index) => {
      const previous = points[index - 1];
      if (!previous) return null;
      const at = new Date(point.at).getTime();
      const delta = point.price - previous.price;
      const pct = previous.price > 0 ? (delta / previous.price) * 100 : 0;
      const event = point.volume === 0 ? events.find((item) => Math.abs(new Date(item.at).getTime() - at) < 4000) : undefined;
      const what =
        point.volume > 0
          ? `${delta >= 0 ? "Bought" : "Sold"} ${point.volume.toLocaleString("en-NG")} shares`
          : event
            ? event.note
            : "Price updated";
      return { at, price: point.price, delta, pct, what };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .slice(-limit)
    .reverse();

  if (rows.length === 0) return null;

  return (
    <section aria-label="What moved the price" className={className}>
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">What moved the price</h2>
      <ul className="mt-2 divide-y divide-black/10 border-y border-black/10 text-sm">
        {rows.map((row) => (
          <li key={row.at} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate">{row.what}</p>
              <p className="text-xs text-muted-foreground">{new Date(row.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-medium">{formatCurrency(row.price)}</p>
              <p className={cn("text-xs font-medium", row.delta >= 0 ? "text-emerald-700" : "text-red-700")}>
                {row.delta >= 0 ? "+" : "-"}
                {formatCurrency(Math.abs(row.delta))} ({row.pct >= 0 ? "+" : ""}
                {row.pct.toFixed(2)}%)
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
