"use client";

import * as React from "react";
import { cn, formatCurrency } from "@/lib/utils";

type Point = { price: number; volume: number; at: string };

const RANGES = [
  { label: "5m", ms: 5 * 60_000 },
  { label: "30m", ms: 30 * 60_000 },
  { label: "1h", ms: 60 * 60_000 },
  { label: "All", ms: Infinity },
] as const;

const W = 640;
const H = 240;
const PAD = { top: 12, right: 8, bottom: 22, left: 8 };

/** A live price chart: area line, volume bars, a hover read-out, and a few time ranges. */
export function PriceChart({ points }: { points: Point[] }) {
  const [range, setRange] = React.useState<(typeof RANGES)[number]["label"]>("30m");
  const [hover, setHover] = React.useState<number | null>(null);

  const shown = React.useMemo(() => {
    const spec = RANGES.find((item) => item.label === range) ?? RANGES[3];
    const cutoff = spec.ms === Infinity ? 0 : Date.now() - spec.ms;
    const inside = points.filter((point) => new Date(point.at).getTime() >= cutoff);
    return inside.length >= 2 ? inside : points.slice(-Math.max(2, Math.min(points.length, 40)));
  }, [points, range]);

  if (shown.length < 2) {
    return <div className="flex h-60 items-center justify-center rounded-2xl bg-white/60 text-sm text-muted-foreground">Waiting for the first trades…</div>;
  }

  const prices = shown.map((point) => point.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const pad = (max - min || max * 0.01) * 0.12;
  const lo = min - pad;
  const hi = max + pad;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (index / (shown.length - 1)) * innerW;
  const y = (price: number) => PAD.top + (1 - (price - lo) / (hi - lo)) * innerH * 0.8;
  const volumeMax = Math.max(1, ...shown.map((point) => point.volume));

  const line = shown.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.price).toFixed(1)}`).join(" ");
  const area = `${line} L${x(shown.length - 1).toFixed(1)},${PAD.top + innerH * 0.8} L${PAD.left},${PAD.top + innerH * 0.8} Z`;
  const first = shown[0]!.price;
  const last = shown[shown.length - 1]!.price;
  const up = last >= first;
  const colour = up ? "#059669" : "#dc2626";
  const active = hover !== null ? shown[hover] : null;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(shown.length - 1, Math.round(((ratio * W - PAD.left) / innerW) * (shown.length - 1)))));
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-display text-3xl font-semibold tabular-nums tracking-tight">
            {formatCurrency(active ? active.price : last)}
          </p>
          <p className={cn("text-sm font-medium tabular-nums", change >= 0 ? "text-emerald-700" : "text-red-700")}>
            {change >= 0 ? "+" : ""}
            {change.toFixed(2)}% {active ? new Date(active.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : `over ${range === "All" ? "all time" : range}`}
          </p>
        </div>
        <div className="flex gap-1" role="tablist" aria-label="Chart range">
          {RANGES.map((item) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={range === item.label}
              onClick={() => setRange(item.label)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                range === item.label ? "bg-black text-white" : "text-muted-foreground hover:bg-black/5"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-auto w-full touch-pan-y select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Share price chart"
      >
        <defs>
          <linearGradient id="priceFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.25" />
            <stop offset="100%" stopColor={colour} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((tick) => (
          <line key={tick} x1={PAD.left} x2={W - PAD.right} y1={PAD.top + innerH * 0.8 * tick} y2={PAD.top + innerH * 0.8 * tick} stroke="rgba(0,0,0,0.06)" />
        ))}
        {shown.map((point, index) => (
          <rect
            key={index}
            x={x(index) - 1.5}
            width={3}
            y={H - PAD.bottom - (point.volume / volumeMax) * (innerH * 0.2)}
            height={(point.volume / volumeMax) * (innerH * 0.2)}
            fill="rgba(0,0,0,0.12)"
          />
        ))}
        <path d={area} fill="url(#priceFill)" />
        <path d={line} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <text x={PAD.left} y={H - 6} fontSize="10" fill="#64748b">
          {formatCurrency(min, { symbol: false })} low
        </text>
        <text x={W - PAD.right} y={H - 6} fontSize="10" fill="#64748b" textAnchor="end">
          {formatCurrency(max, { symbol: false })} high
        </text>
        {hover !== null && active ? (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgba(0,0,0,0.25)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(active.price)} r="4.5" fill={colour} stroke="white" strokeWidth="2" />
          </g>
        ) : (
          <circle cx={x(shown.length - 1)} cy={y(last)} r="4" fill={colour} stroke="white" strokeWidth="2" />
        )}
      </svg>
    </div>
  );
}
