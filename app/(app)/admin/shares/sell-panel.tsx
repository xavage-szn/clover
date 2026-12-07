"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { sellAllShares, sellShares, type SellResult } from "./actions";

const field =
  "w-full border-0 border-b border-black/20 bg-transparent px-0 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-emerald-600";

/** Turns shares into cash. The sale pays into the admin wallet at the current price, less the market's spread. */
export function SellPanel({ ticker, held, price }: { ticker?: string; held: number; price: number }) {
  const router = useRouter();
  const [units, setUnits] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<SellResult | null>(null);

  const wanted = Math.min(held, Math.max(0, Math.floor(Number(units) || 0)));

  async function run(all: boolean) {
    setBusy(true);
    setResult(null);
    const outcome = ticker && !all ? await sellShares({ ticker, units: Number(units) }) : ticker ? await sellShares({ ticker, units: held }) : await sellAllShares();
    setResult(outcome);
    setBusy(false);
    if (outcome.ok) {
      setUnits("");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      {ticker ? (
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Shares to sell (you hold {held.toLocaleString("en-NG")})</span>
          <input className={field} type="number" inputMode="numeric" min={1} max={held} value={units} onChange={(e) => setUnits(e.target.value)} placeholder="0" />
          <span className="mt-1 block text-xs text-muted-foreground">
            About {formatCurrency(wanted * price)} at the current price. The market keeps a small spread.
          </span>
        </label>
      ) : null}
      {result ? (
        <p className={`border-l-2 pl-4 text-sm ${result.ok ? "border-emerald-500 text-emerald-800" : "border-destructive text-destructive"}`}>{result.message}</p>
      ) : null}
      <div className="flex gap-3">
        {ticker ? (
          <Button type="button" disabled={busy || wanted < 1} onClick={() => void run(false)} className="flex-1 rounded-full">
            {busy ? "Selling…" : "Sell for cash"}
          </Button>
        ) : null}
        <Button type="button" variant="outline" disabled={busy || held < 1} onClick={() => void run(true)} className="flex-1 rounded-full">
          {busy ? "Selling…" : ticker ? "Sell all" : "Sell everything for cash"}
        </Button>
      </div>
    </div>
  );
}
