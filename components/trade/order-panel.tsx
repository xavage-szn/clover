"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { cn, formatCurrency } from "@/lib/utils";

type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
};

/** Buy or sell at the market. The price moves a little with the size of the order. */
export function OrderPanel({
  companyId,
  ticker,
  price,
  totalShares,
  marketUnits,
  held,
  balance,
  canTrade,
  reason,
}: {
  companyId: string;
  ticker: string;
  price: number;
  totalShares: number;
  marketUnits: number;
  held: number;
  balance: number;
  canTrade: boolean;
  reason?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [side, setSide] = React.useState<"buy" | "sell">("buy");
  const [units, setUnits] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [contractId, setContractId] = React.useState<string | null>(null);

  const count = Math.floor(Number(units) || 0);
  const impact = Math.min(0.05, (count / Math.max(totalShares, 1)) * 1.5);
  const estimate = count * price * (side === "buy" ? 1 + 0.004 + impact / 2 : 1 - 0.004 - impact / 2);
  const max = side === "buy" ? Math.floor(marketUnits) : Math.floor(held);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (count < 1) {
      toast({ variant: "error", title: "Enter how many shares", description: "Trade at least 1 share." });
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await (createClient() as unknown as Rpc).rpc("market_order", {
        p_company_id: companyId,
        p_side: side,
        p_units: count,
      });
      if (error) throw new Error(error.message);
      setContractId(side === "buy" ? ((data?.contract_id as string | null) ?? null) : null);
      toast({
        variant: "success",
        title: `${side === "buy" ? "Bought" : "Sold"} ${count.toLocaleString("en-NG")} ${ticker}`,
        description: `${formatCurrency(Number(data?.amount ?? estimate))} at about ${formatCurrency(Number(data?.price ?? price))} a share.`,
      });
      setUnits("");
      router.refresh();
    } catch (error) {
      toast({ variant: "error", title: "Order failed", description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 rounded-full bg-black/5 p-1" role="tablist" aria-label="Order side">
        {(["buy", "sell"] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={side === item}
            onClick={() => setSide(item)}
            className={cn(
              "rounded-full py-2 text-sm font-semibold capitalize transition-colors",
              side === item ? (item === "buy" ? "bg-emerald-600 text-white" : "bg-red-600 text-white") : "text-muted-foreground"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <label htmlFor="trade-units">Shares</label>
          <button type="button" className="font-medium text-foreground hover:underline" onClick={() => setUnits(String(max))}>
            Max {max.toLocaleString("en-NG")}
          </button>
        </div>
        <Input
          id="trade-units"
          type="number"
          min={1}
          max={max}
          step={1}
          inputMode="numeric"
          placeholder="0"
          value={units}
          onChange={(event) => setUnits(event.target.value)}
          disabled={!canTrade || busy}
        />
      </div>

      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Market price</dt>
          <dd className="tabular-nums">{formatCurrency(price)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Estimated {side === "buy" ? "cost" : "proceeds"}</dt>
          <dd className="font-semibold tabular-nums">{count > 0 ? formatCurrency(estimate) : "—"}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Price impact</dt>
          <dd className="tabular-nums">{count > 0 ? `${side === "buy" ? "+" : "-"}${(impact * 100).toFixed(2)}%` : "—"}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{side === "buy" ? "Wallet" : "You own"}</dt>
          <dd className="tabular-nums">{side === "buy" ? formatCurrency(balance) : `${held.toLocaleString("en-NG")} ${ticker}`}</dd>
        </div>
      </dl>

      <Button type="submit" className={cn("w-full", side === "sell" && "bg-red-600 hover:bg-red-700")} disabled={!canTrade || busy}>
        {busy ? <Loader2 className="animate-spin" /> : null}
        {side === "buy" ? "Buy" : "Sell"} {ticker}
      </Button>
      {!canTrade && reason ? <p className="text-center text-xs text-muted-foreground">{reason}</p> : null}
      {contractId ? (
        <Link href={`/contracts/${contractId}`} className="flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
          <FileText className="size-4" />
          View your share contract
        </Link>
      ) : null}
    </form>
  );
}
