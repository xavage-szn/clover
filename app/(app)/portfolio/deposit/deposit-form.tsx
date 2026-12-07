"use client";

import * as React from "react";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { depositSchema } from "@/lib/validations";
import { cn } from "@/lib/utils";

const PRESETS = [5_000, 10_000, 25_000, 50_000, 100_000] as const;

/** Add-money form that sits directly on the page background: no panels, only lines. */
export function DepositForm() {
  const { toast } = useToast();
  const [amount, setAmount] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = depositSchema.safeParse({ amount });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid amount.");
      return;
    }

    setError(undefined);
    setLoading(true);

    try {
      const response = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: parsed.data.amount }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        authorization_url?: string;
        error?: string;
      };

      if (!response.ok || !payload.authorization_url) {
        throw new Error(payload.error ?? "We could not start your deposit. Please try again.");
      }

      toast({
        title: "Redirecting to Paystack",
        description: "Complete the payment to add funds to your balance.",
        variant: "info",
      });
      window.location.assign(payload.authorization_url);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Something went wrong. Try again.";
      setError(message);
      setLoading(false);
      toast({ title: "Deposit could not be started", description: message, variant: "error" });
    }
  }

  const selected = Number(amount);

  return (
    <form onSubmit={handleSubmit} className="space-y-10">
      <div>
        <label htmlFor="deposit-amount" className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Amount
        </label>
        <div className="mt-3 flex items-baseline gap-3 border-b-2 border-black/80 pb-3 focus-within:border-emerald-600">
          <span className="text-4xl font-semibold text-muted-foreground">₦</span>
          <input
            id="deposit-amount"
            type="number"
            min={1000}
            step="1"
            inputMode="numeric"
            placeholder="0"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              if (error) setError(undefined);
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "deposit-error" : "deposit-hint"}
            disabled={loading}
            autoFocus
            className="w-full bg-transparent text-5xl font-semibold tabular-nums tracking-tight outline-none placeholder:text-black/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        </div>
        {error ? (
          <p id="deposit-error" role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        ) : (
          <p id="deposit-hint" className="mt-3 text-sm text-muted-foreground">
            Minimum deposit is ₦1,000. A 0.5% fee is taken from each deposit. Funds appear once the payment is confirmed.
          </p>
        )}
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Quick amounts</p>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={loading}
              onClick={() => {
                setAmount(String(preset));
                setError(undefined);
              }}
              className={cn(
                "border-b-2 pb-1 text-base font-medium tabular-nums transition-colors disabled:opacity-50",
                selected === preset
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-foreground/70 hover:border-black/30"
              )}
            >
              ₦{preset.toLocaleString("en-NG")}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-black/10 border-y border-black/10 text-sm">
        <li className="flex items-center justify-between py-4">
          <span className="text-muted-foreground">Payment method</span>
          <span className="font-medium">Paystack checkout</span>
        </li>
        <li className="flex items-center justify-between py-4">
          <span className="text-muted-foreground">Fee</span>
          <span className="font-medium">None from Clover</span>
        </li>
        <li className="flex items-start gap-3 py-4 text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" />
          <span>
            You&apos;ll be redirected to Paystack to pay. Clover never sees or stores your card details.
          </span>
        </li>
      </ul>

      <button
        type="submit"
        disabled={loading}
        className="group inline-flex items-center gap-3 rounded-full bg-black px-7 py-4 text-sm font-semibold text-white transition-all hover:gap-4 hover:bg-neutral-800 disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Redirecting…
          </>
        ) : (
          <>
            Continue to Paystack
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </>
        )}
      </button>
    </form>
  );
}
