"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Loader2, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
};

/** Buy shares straight from a company's offering at its listed price. */
export function BuyOffering({
  listingId,
  ticker,
  price,
  unitsLeft,
  disabled,
  disabledReason,
}: {
  listingId: string;
  ticker: string;
  price: number;
  unitsLeft: number;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [units, setUnits] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [contractId, setContractId] = React.useState<string | null>(null);

  const count = Math.floor(Number(units) || 0);
  const cost = count * price;

  async function buy(event: React.FormEvent) {
    event.preventDefault();
    if (count < 1) {
      toast({ variant: "error", title: "Enter how many shares", description: "Buy at least 1 share." });
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await (createClient() as unknown as Rpc).rpc("buy_offering_shares", {
        p_listing_id: listingId,
        p_units: count,
      });
      if (error) throw new Error(error.message);
      setContractId((data?.contract_id as string | null) ?? null);
      setUnits("");
      toast({ variant: "success", title: `You now own ${count} ${ticker} shares`, description: `${formatCurrency(cost)} went into the company.` });
      router.refresh();
    } catch (error) {
      toast({ variant: "error", title: "Purchase failed", description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={buy} className="space-y-3">
      <div className="flex gap-2">
        <Input
          type="number"
          min={1}
          max={unitsLeft}
          step={1}
          inputMode="numeric"
          placeholder={`Shares (up to ${Math.floor(unitsLeft).toLocaleString("en-NG")})`}
          value={units}
          onChange={(event) => setUnits(event.target.value)}
          disabled={disabled || busy}
          aria-label="Number of shares"
        />
        <Button type="submit" disabled={disabled || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ShoppingCart />}
          Buy
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {count > 0 ? `${count.toLocaleString("en-NG")} shares at ${formatCurrency(price)} is ${formatCurrency(cost)}. ` : ""}
        {disabled && disabledReason ? disabledReason : "The money goes into the company and you start earning dividends."}
      </p>
      {contractId ? (
        <Link href={`/contracts/${contractId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
          <FileText className="size-4" />
          View your share contract
        </Link>
      ) : null}
    </form>
  );
}
