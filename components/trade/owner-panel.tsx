"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Loader2, Rocket, Tag } from "lucide-react";
import { Countdown } from "@/components/simulation/countdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

/** The company owner's controls: take the company live, then offer shares as an opportunity. */
export function OwnerPanel({
  companyId,
  status,
  price,
  freeUnits,
  offeringId,
  verified,
  verificationFee,
  releaseAt,
  balance,
}: {
  companyId: string;
  status: string;
  price: number;
  freeUnits: number;
  offeringId: string | null;
  verified: boolean;
  verificationFee: number;
  releaseAt: string | null;
  balance: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [units, setUnits] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);

  async function call(label: string, fn: string, args: Record<string, unknown>, success: string) {
    setBusy(label);
    try {
      const { error } = await (createClient() as unknown as Rpc).rpc(fn, args);
      if (error) throw new Error(error.message);
      toast({ variant: "success", title: success });
      setUnits("");
      router.refresh();
    } catch (error) {
      toast({ variant: "error", title: "That did not work", description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  if (status === "queued") {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Your capital deposit is in and the company is waiting in the listing queue. It goes live on the market automatically.
        </p>
        <Countdown to={releaseAt} prefix="Lists in" closedLabel="Listing now" className="text-sm font-semibold" />
      </div>
    );
  }

  if (status === "registered") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Your company is registered. Going live opens trading: 20% of the shares move to the market and a starting reserve backs sales.
        </p>
        <Button className="w-full" disabled={busy !== null} onClick={() => call("live", "go_live_company", { p_company_id: companyId }, "Your company is live")}>
          {busy === "live" ? <Loader2 className="animate-spin" /> : <Rocket />}
          Go live
        </Button>
      </div>
    );
  }

  const count = Math.floor(Number(units) || 0);
  return (
    <div className="space-y-5">
      {verified ? (
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
          <BadgeCheck className="size-4 fill-emerald-500 text-white" />
          Verified. Your company ranks first on the market and opportunity lists.
        </p>
      ) : (
        <div className="space-y-2 rounded-2xl bg-emerald-50/70 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <BadgeCheck className="size-4 text-emerald-600" />
            Get verified
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            A verified checkmark builds investor confidence and moves your company to the top of the market and the opportunities lists. One-time fee of {formatCurrency(verificationFee)}.
          </p>
          <Button
            className="w-full"
            disabled={busy !== null || balance < verificationFee}
            onClick={() => call("verify", "verify_company", { p_company_id: companyId }, "Your company is verified")}
          >
            {busy === "verify" ? <Loader2 className="animate-spin" /> : <BadgeCheck />}
            Pay {formatCurrency(verificationFee)} and verify
          </Button>
          {balance < verificationFee ? <p className="text-xs text-destructive">Your wallet balance is too low for this fee.</p> : null}
        </div>
      )}
      {offeringId ? (
        <>
          <p className="text-sm text-muted-foreground">Your shares are on offer as an opportunity. Investors can buy them from the opportunities page.</p>
          <Button
            variant="outline"
            className="w-full bg-white"
            disabled={busy !== null}
            onClick={() => call("cancel", "cancel_company_offering", { p_listing_id: offeringId }, "Offering withdrawn")}
          >
            {busy === "cancel" ? <Loader2 className="animate-spin" /> : null}
            Withdraw the offering
          </Button>
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void call("list", "list_company_shares", { p_company_id: companyId, p_units: count }, "Shares listed as an opportunity");
          }}
        >
          <p className="text-sm text-muted-foreground">
            List some of your shares for sale at {formatCurrency(price)} each. The money goes into the company, not your wallet.
          </p>
          <Input
            type="number"
            min={1}
            max={freeUnits}
            step={1}
            inputMode="numeric"
            placeholder={`Shares to list (up to ${Math.floor(freeUnits).toLocaleString("en-NG")})`}
            value={units}
            onChange={(event) => setUnits(event.target.value)}
            aria-label="Shares to list"
          />
          <Button type="submit" className="w-full" disabled={busy !== null || count < 1}>
            {busy === "list" ? <Loader2 className="animate-spin" /> : <Tag />}
            List {count > 0 ? `${count.toLocaleString("en-NG")} shares (${formatCurrency(count * price)})` : "shares for sale"}
          </Button>
        </form>
      )}
    </div>
  );
}
