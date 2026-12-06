"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

/** A farmer adds profit from their available balance. Shareholders get their dividend share at once. */
export function ProfitForm({ listingId, pays }: { listingId: string; pays: "dividends" | "value" }) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1000) {
      setError("Enter at least ₦1,000.");
      return;
    }
    setBusy(true);
    setError("");
    const supabase = createClient() as unknown as SupabaseClient;
    const { error: rpcError } = await supabase.rpc("inject_profit", { p_listing_id: listingId, p_amount: value });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    toast({
      variant: "success",
      title: "Profit added",
      description: `${formatCurrency(value)} was added to the project.`,
    });
    setAmount("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <Input
          type="number"
          min={1000}
          step={1000}
          inputMode="numeric"
          placeholder="Profit amount (₦)"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          aria-label="Profit amount"
        />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <TrendingUp />}
          Add profit
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {pays === "dividends"
          ? "Part is paid to shareholders as dividends and the rest raises the value of every share."
          : "The profit raises the value of the whole pool. It comes from your available balance."}
      </p>
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
    </form>
  );
}
