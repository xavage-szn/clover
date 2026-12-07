"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, Loader2, Send } from "lucide-react";
import { requestBotReply } from "@/components/offers/bot-watcher";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { FundingModel } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };

/** The full-page form for adjusting the terms of an open offer. */
export function AdjustTermsForm({
  offerId,
  fundingModel,
  isFarmer,
  amount: currentAmount,
  equityOffered,
  fixedGainRate,
  durationMonths,
  maxAmount,
}: {
  offerId: string;
  fundingModel: FundingModel;
  isFarmer: boolean;
  amount: number;
  equityOffered: number | null;
  fixedGainRate: number | null;
  durationMonths: number;
  maxAmount: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState(String(currentAmount));
  const [equity, setEquity] = React.useState(equityOffered === null ? "" : String(equityOffered));
  const [gain, setGain] = React.useState(fixedGainRate === null ? "" : String(fixedGainRate));
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const isEquity = fundingModel === "equity";
  const isLoan = fundingModel === "fixed_gain";
  const termLabel = isEquity ? "Stake" : isLoan ? "Interest" : "Price";
  const currentTerm = isEquity ? `${equityOffered ?? 0}%` : isLoan ? `${fixedGainRate ?? 0}%` : "Fixed";
  const newTerm = isEquity ? `${equity || 0}%` : isLoan ? `${gain || 0}%` : "Fixed";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1000) return setError("The amount must be at least ₦1,000.");
    if (value > maxAmount + 0.01) return setError(`The project only needs ${formatCurrency(maxAmount)} more.`);
    if (isEquity && !(Number(equity) > 0)) return setError("Enter the stake in percent.");
    if (isLoan && !(Number(gain) > 0)) return setError("Enter the interest rate in percent.");

    const summary = `${formatCurrency(value)}${isEquity ? ` for a ${equity}% stake` : isLoan ? ` at ${gain}% interest` : ""}`;
    setBusy(true);
    setError("");
    try {
      const { error: rpcError } = await (createClient() as unknown as Rpc).rpc("respond_offer", {
        p_offer_id: offerId,
        p_action: "counter",
        p_amount: value,
        p_equity_offered: isEquity ? Number(equity) : null,
        p_fixed_gain_rate: isLoan ? Number(gain) : null,
        p_duration_months: durationMonths,
        // A note is optional. Without one the chat shows what changed.
        p_message: note.trim().length >= 2 ? note.trim() : `Updated the terms to ${summary}.`,
      });
      if (rpcError) throw new Error(rpcError.message);
      toast({ variant: "success", title: "Terms sent", description: "The other party can accept them or send their own." });
      if (!isFarmer) requestBotReply(offerId);
      router.push(`/messages/${offerId}`);
      router.refresh();
    } catch (err) {
      const description = err instanceof Error ? err.message : "Please try again.";
      setError(description);
      toast({ variant: "error", title: "Could not update the terms", description });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" noValidate>
      <div className="space-y-5">
        <section className="rounded-3xl border border-black/5 bg-white/85 p-5 shadow-sm backdrop-blur sm:p-6">
          <h2 className="text-base font-semibold">Change the terms</h2>
          <p className="mt-1 text-xs text-muted-foreground">Set what you would agree to. The other party can accept it or reply with their own.</p>
          <div className="mt-5 space-y-5">
            <FormField label="Amount" htmlFor="adjust-amount" required>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">₦</span>
                <Input
                  id="adjust-amount"
                  type="number"
                  min={1000}
                  max={maxAmount}
                  step={1000}
                  inputMode="numeric"
                  className="h-14 pl-9 text-xl font-semibold"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </FormField>

            {isEquity ? (
              <FormField label="Stake (%)" htmlFor="adjust-equity" required>
                <Input id="adjust-equity" type="number" min={0.1} max={80} step={0.1} className="h-12 text-lg font-semibold" value={equity} onChange={(event) => { setEquity(event.target.value); setError(""); }} />
              </FormField>
            ) : isLoan ? (
              <FormField label="Interest rate (%)" htmlFor="adjust-gain" required>
                <Input id="adjust-gain" type="number" min={1} max={100} step={0.5} className="h-12 text-lg font-semibold" value={gain} onChange={(event) => { setGain(event.target.value); setError(""); }} />
              </FormField>
            ) : (
              <p className="rounded-xl bg-emerald-50/70 p-4 text-sm text-muted-foreground">Shares have a fixed price, so only the amount can change.</p>
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-black/5 bg-white/85 p-5 shadow-sm backdrop-blur sm:p-6">
          <h2 className="text-base font-semibold">Add a note</h2>
          <p className="mt-1 text-xs text-muted-foreground">Optional. Say why you changed the terms, or leave it blank.</p>
          <Textarea className="mt-4" value={note} onChange={(event) => setNote(event.target.value)} placeholder="I can agree to these terms if…" maxLength={1000} />
        </section>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="space-y-4 rounded-3xl border border-emerald-900/10 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,60,35,0.12)] backdrop-blur">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">What changes</p>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="flex items-center gap-1.5 tabular-nums">
                <span className="text-muted-foreground line-through">{formatCurrency(currentAmount)}</span>
                <ArrowRight className="size-3.5" />
                <span className="font-semibold">{formatCurrency(Number(amount) || 0)}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">{termLabel}</dt>
              <dd className="flex items-center gap-1.5">
                <span className="text-muted-foreground line-through">{currentTerm}</span>
                <ArrowRight className="size-3.5" />
                <span className="font-semibold">{newTerm}</span>
              </dd>
            </div>
          </dl>
          {error ? (
            <p className="flex items-start gap-2 text-sm font-medium text-destructive" role="alert">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Send adjusted terms
          </Button>
        </div>
      </aside>
    </form>
  );
}
