"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

/** In the settlement stage the business injects profit so investors can be paid what they are owed. */
export function ReconcileForm({ listingId, shortfall }: { listingId: string; shortfall: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState(shortfall > 0 ? String(Math.ceil(shortfall)) : "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1) {
      setError("Enter the amount to inject.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: rpcError } = await (createClient() as unknown as SupabaseClient).rpc("reconcile_account", {
      p_listing_id: listingId,
      p_amount: value,
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    toast({ variant: "success", title: "Funds injected", description: `${formatCurrency(value)} went into the pool for settlement.` });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <Input
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          placeholder="Amount to inject (₦)"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          aria-label="Amount to inject"
        />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Scale />}
          Inject
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {shortfall > 0
          ? `Investors are owed ${formatCurrency(shortfall)} more than the pool holds. Anyone the pool cannot cover is paid in part, last in line first.`
          : "The pool covers everything investors are owed. You can still add more."}
      </p>
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
    </form>
  );
}
