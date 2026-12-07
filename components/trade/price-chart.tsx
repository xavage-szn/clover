"use client";

import * as React from "react";
import { cn, formatCurrency } from "@/lib/utils";

type Point = { price: number; volume: number; at: string };
export type ChartEvent = { kind: string; amount: number | null; note: string; at: string };
type Tick = { price: number; volume: number; t: number };
type Candle = { open: number; high: number; low: number; close: number; volume: number; from: number; to: number };

const RANGES = [
  { label: "5m", ms: 5 * 60_000 },
  { label: "30m", ms: 30 * 60_000 },
  { label: "1h", ms: 60 * 60_000 },
  { label: "All", ms: Infinity },
] as const;

const W = 640;
const H = 270;
const PAD = { top: 12, right: 8, bottom: 22, left: 8 };
const CANDLES = 36;

function clock(t: number, withSeconds: boolean) {
  return new Date(t).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", ...(withSeconds ? { second: "2-digit" } : {}) });
}

/**
 * A live price chart with a line and a candlestick view. Every number on it is read from the same window of
 * data: the open, high, low and close, the change in naira and percent, and the company's value at the start
 * and end of that window. Profit and loss events sit on the time axis so a move can be traced to its cause.
 */
export function PriceChart({
  points,
  events = [],
  totalShares,
}: {
  points: Point[];
  events?: ChartEvent[];
  /** When given, the chart also shows what the company was worth at the start and end of the window. */
  totalShares?: number;
}) {
  const [range, setRange] = React.useState<(typeof RANGES)[number]["label"]>("30m");
  const [mode, setMode] = React.useState<"line" | "candles">("line");
  const [hoverX, setHoverX] = React.useState<number | null>(null);

  const data = React.useMemo(() => {
    const ticks: Tick[] = points.map((point) => ({ price: point.price, volume: point.volume, t: new Date(point.at).getTime() }));
    if (ticks.length === 0) return null;
    const now = Math.max(Date.now(), ticks[ticks.length - 1]!.t);
    const spec = RANGES.find((item) => item.label === range) ?? RANGES[3];
    const start = spec.ms === Infinity ? ticks[0]!.t : now - spec.ms;
    const inside = ticks.filter((tick) => tick.t >= start);
    // The price the window opened at is the last price before it, so the change always matches the chart.
    const anchor = [...ticks].reverse().find((tick) => tick.t < start);
    const series: Tick[] = [];
    if (anchor) series.push({ price: anchor.price, volume: 0, t: start });
    series.push(...inside);
    const lastPrice = ticks[ticks.length - 1]!.price;
    if (series.length === 0) series.push({ price: lastPrice, volume: 0, t: start });
    const last = series[series.length - 1]!;
    if (last.t < now) series.push({ price: last.price, volume: 0, t: now });
    return { series, inside, start: series[0]!.t, end: Math.max(now, last.t) };
  }, [points, range]);

  if (!data || points.length < 2) {
    return <div className="flex h-60 items-center justify-center text-sm text-muted-foreground">Waiting for the first trades…</div>;
  }

  const { series, inside, start, end } = data;
  const span = Math.max(1, end - start);
  const open = series[0]!.price;
  const close = series[series.length - 1]!.price;
  const prices = series.map((tick) => tick.price);
  const high = Math.max(...prices);
  const low = Math.min(...prices);
  const volume = inside.reduce((sum, tick) => sum + tick.volume, 0);
  const trades = inside.filter((tick) => tick.volume > 0).length;
  const change = close - open;
  const pct = open > 0 ? (change / open) * 100 : 0;
  const up = close >= open;
  const colour = up ? "#059669" : "#dc2626";

  const bucketMs = span / CANDLES;
  const candles: Candle[] = [];
  let previousClose = open;
  for (let index = 0; index < CANDLES; index += 1) {
    const from = start + index * bucketMs;
    const to = from + bucketMs;
    const bucket = series.filter((tick) => tick.t >= from && (index === CANDLES - 1 ? tick.t <= to : tick.t < to));
    if (bucket.length === 0) continue;
    const bucketPrices = bucket.map((tick) => tick.price);
    const candle: Candle = {
      open: previousClose,
      close: bucket[bucket.length - 1]!.price,
      high: Math.max(previousClose, ...bucketPrices),
      low: Math.min(previousClose, ...bucketPrices),
      volume: bucket.reduce((sum, tick) => sum + tick.volume, 0),
      from,
      to,
    };
    previousClose = candle.close;
    candles.push(candle);
  }

  const pad = (high - low || high * 0.01) * 0.14;
  const lo = low - pad;
  const hi = high + pad;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const plotH = innerH * 0.76;
  const x = (t: number) => PAD.left + ((t - start) / span) * innerW;
  const y = (price: number) => PAD.top + (1 - (price - lo) / (hi - lo)) * plotH;
  const volumeMax = Math.max(1, ...(mode === "candles" ? candles.map((candle) => candle.volume) : series.map((tick) => tick.volume)));
  const baseline = PAD.top + plotH;

  const line = series.map((tick, index) => `${index === 0 ? "M" : "L"}${x(tick.t).toFixed(1)},${y(tick.price).toFixed(1)}`).join(" ");
  const area = `${line} L${x(series[series.length - 1]!.t).toFixed(1)},${baseline} L${x(series[0]!.t).toFixed(1)},${baseline} Z`;

  const marks = events
    .map((event) => ({ ...event, t: new Date(event.at).getTime() }))
    .filter((event) => event.t >= start && event.t <= end && /profit|loss/.test(event.kind));

  // What the pointer is on: the nearest tick or candle, and any event close to it.
  const pointerT = hoverX === null ? null : start + ((hoverX - PAD.left) / innerW) * span;
  const nearestTick = pointerT === null ? null : series.reduce((best, tick) => (Math.abs(tick.t - pointerT) < Math.abs(best.t - pointerT) ? tick : best));
  const nearestCandle =
    pointerT === null ? null : candles.find((candle) => pointerT >= candle.from && pointerT <= candle.to) ?? null;
  const nearestEvent =
    pointerT === null
      ? null
      : marks.reduce<(typeof marks)[number] | null>(
          (best, event) => (Math.abs(x(event.t) - (hoverX ?? 0)) < 12 && (!best || Math.abs(event.t - pointerT) < Math.abs(best.t - pointerT)) ? event : best),
          null
        );

  const shownClose = mode === "candles" && nearestCandle ? nearestCandle.close : nearestTick ? nearestTick.price : close;
  const bandWidth = Math.max(2, (innerW / CANDLES) * 0.62);
  const withSeconds = span <= 3_600_000;
  const valueNow = totalShares ? close * totalShares : null;
  const valueThen = totalShares ? open * totalShares : null;

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setHoverX(Math.max(PAD.left, Math.min(W - PAD.right, ((event.clientX - box.left) / box.width) * W)));
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-3xl font-semibold tabular-nums tracking-tight">{formatCurrency(shownClose)}</p>
          <p className={cn("text-sm font-medium tabular-nums", change >= 0 ? "text-emerald-700" : "text-red-700")}>
            {change >= 0 ? "+" : "-"}
            {formatCurrency(Math.abs(change))} ({pct >= 0 ? "+" : ""}
            {pct.toFixed(2)}%) <span className="font-normal text-muted-foreground">over {range === "All" ? "all time" : range}</span>
          </p>
          {valueNow !== null && valueThen !== null ? (
            <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              Company value {formatCurrency(valueNow)} ({valueNow >= valueThen ? "+" : "-"}
              {formatCurrency(Math.abs(valueNow - valueThen))} over this window)
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1.5">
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
          <div className="flex gap-3 text-xs font-semibold" role="tablist" aria-label="Chart style">
            {(["line", "candles"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={mode === item}
                onClick={() => setMode(item)}
                className={cn("border-b-2 pb-0.5 capitalize transition-colors", mode === item ? "border-emerald-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-auto w-full touch-pan-y select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHoverX(null)}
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
          <line key={tick} x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH * tick} y2={PAD.top + plotH * tick} stroke="rgba(0,0,0,0.06)" />
        ))}

        {/* volume */}
        {mode === "candles"
          ? candles.map((candle) => (
              <rect
                key={candle.from}
                x={x((candle.from + candle.to) / 2) - bandWidth / 2}
                width={bandWidth}
                y={H - PAD.bottom - (candle.volume / volumeMax) * (innerH * 0.17)}
                height={(candle.volume / volumeMax) * (innerH * 0.17)}
                fill="rgba(0,0,0,0.12)"
              />
            ))
          : series
              .filter((tick) => tick.volume > 0)
              .map((tick, index) => (
                <rect key={index} x={x(tick.t) - 1.5} width={3} y={H - PAD.bottom - (tick.volume / volumeMax) * (innerH * 0.17)} height={(tick.volume / volumeMax) * (innerH * 0.17)} fill="rgba(0,0,0,0.12)" />
              ))}

        {mode === "line" ? (
          <>
            <path d={area} fill="url(#priceFill)" />
            <path d={line} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : (
          candles.map((candle) => {
            const rising = candle.close >= candle.open;
            const fill = rising ? "#059669" : "#dc2626";
            const cx = x((candle.from + candle.to) / 2);
            const top = y(Math.max(candle.open, candle.close));
            const bottom = y(Math.min(candle.open, candle.close));
            return (
              <g key={candle.from}>
                <line x1={cx} x2={cx} y1={y(candle.high)} y2={y(candle.low)} stroke={fill} strokeWidth="1.4" />
                <rect x={cx - bandWidth / 2} width={bandWidth} y={top} height={Math.max(1.4, bottom - top)} fill={fill} rx="1" />
              </g>
            );
          })
        )}

        {/* profit and loss events on the time axis */}
        {marks.map((event, index) => {
          const gain = event.kind === "profit";
          const cx = x(event.t);
          const cy = baseline + 9;
          return (
            <polygon
              key={`${event.t}-${index}`}
              points={gain ? `${cx},${cy - 5} ${cx - 4.5},${cy + 3} ${cx + 4.5},${cy + 3}` : `${cx},${cy + 4} ${cx - 4.5},${cy - 4} ${cx + 4.5},${cy - 4}`}
              fill={gain ? "#059669" : "#dc2626"}
              opacity={nearestEvent && nearestEvent.t !== event.t ? 0.45 : 0.95}
            />
          );
        })}

        <text x={PAD.left} y={H - 6} fontSize="10" fill="#64748b">
          {clock(start, withSeconds)}
        </text>
        <text x={W / 2} y={H - 6} fontSize="10" fill="#64748b" textAnchor="middle">
          {formatCurrency(low, { symbol: false })} low · {formatCurrency(high, { symbol: false })} high
        </text>
        <text x={W - PAD.right} y={H - 6} fontSize="10" fill="#64748b" textAnchor="end">
          {clock(end, withSeconds)}
        </text>

        {hoverX !== null && nearestTick ? (
          <g>
            <line x1={hoverX} x2={hoverX} y1={PAD.top} y2={baseline} stroke="rgba(0,0,0,0.25)" strokeDasharray="3 3" />
            {mode === "line" ? <circle cx={x(nearestTick.t)} cy={y(nearestTick.price)} r="4.5" fill={colour} stroke="white" strokeWidth="2" /> : null}
          </g>
        ) : mode === "line" ? (
          <circle cx={x(series[series.length - 1]!.t)} cy={y(close)} r="4" fill={colour} stroke="white" strokeWidth="2" />
        ) : null}
      </svg>

      <p className="mt-1 min-h-[2.5rem] text-xs leading-relaxed text-muted-foreground" aria-live="polite">
        {nearestEvent ? (
          <span className={nearestEvent.kind === "profit" ? "text-emerald-800" : "text-red-800"}>
            {clock(nearestEvent.t, true)}: {nearestEvent.note}
          </span>
        ) : mode === "candles" && nearestCandle ? (
          <span className="tabular-nums">
            {clock(nearestCandle.from, withSeconds)}: open {formatCurrency(nearestCandle.open)}, high {formatCurrency(nearestCandle.high)}, low {formatCurrency(nearestCandle.low)}, close {formatCurrency(nearestCandle.close)}
          </span>
        ) : nearestTick && hoverX !== null ? (
          <span className="tabular-nums">
            {clock(nearestTick.t, true)}: {formatCurrency(nearestTick.price)}
            {nearestTick.volume > 0 ? `, ${nearestTick.volume.toLocaleString("en-NG")} shares traded` : ""}
          </span>
        ) : (
          <>
            Green and red markers under the chart are profit and loss events. Touch or hover a marker to see what happened.
          </>
        )}
      </p>

      <dl className="mt-2 grid grid-cols-3 gap-y-2 border-t border-black/10 pt-3 text-xs sm:grid-cols-6">
        {[
          ["Open", formatCurrency(open)],
          ["High", formatCurrency(high)],
          ["Low", formatCurrency(low)],
          ["Close", formatCurrency(close)],
          ["Volume", `${volume.toLocaleString("en-NG")} sh`],
          ["Trades", String(trades)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
