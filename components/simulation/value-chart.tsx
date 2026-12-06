import type { PoolEvent } from "@/lib/types";

/**
 * Value per share over time, drawn from the pool's fund movements. A dashed line marks the
 * starting price so gains and losses are visible at a glance. Pure SVG, no client code.
 */
export function ValueChart({ events, basePrice }: { events: Pick<PoolEvent, "nav_after" | "created_at" | "kind">[]; basePrice: number }) {
  const points = events
    .filter((event) => event.kind !== "refund")
    .map((event) => ({ t: new Date(event.created_at).getTime(), v: Number(event.nav_after) }))
    .filter((point) => point.v > 0);

  if (points.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
        The value chart appears after the first fund movements.
      </div>
    );
  }

  const width = 640;
  const height = 160;
  const pad = 8;
  const minT = points[0]!.t;
  const maxT = points[points.length - 1]!.t;
  const values = points.map((point) => point.v).concat(basePrice);
  const minV = Math.min(...values) * 0.97;
  const maxV = Math.max(...values) * 1.03;
  const x = (t: number) => pad + (maxT === minT ? 0 : ((t - minT) / (maxT - minT)) * (width - pad * 2));
  const y = (v: number) => height - pad - ((v - minV) / Math.max(1e-9, maxV - minV)) * (height - pad * 2);

  const line = points.map((point) => `${x(point.t).toFixed(1)},${y(point.v).toFixed(1)}`).join(" ");
  const area = `${pad},${height - pad} ${line} ${x(maxT).toFixed(1)},${height - pad}`;
  const last = points[points.length - 1]!.v;
  const up = last >= basePrice;
  const color = up ? "#047857" : "#b91c1c";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-40 w-full" role="img" aria-label="Value per share over time">
      <line x1={pad} x2={width - pad} y1={y(basePrice)} y2={y(basePrice)} stroke="#00000033" strokeDasharray="4 4" />
      <polygon points={area} fill={color} opacity={0.08} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(maxT)} cy={y(last)} r={3.5} fill={color} />
    </svg>
  );
}
