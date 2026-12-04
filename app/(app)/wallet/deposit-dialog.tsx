"use client";

import * as React from "react";
import { ArrowRight, Loader2, Plus, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { depositSchema } from "@/lib/validations";

const PRESETS = [5_000, 10_000, 50_000] as const;

export function DepositDialog({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = React.useState(autoOpen);
  const [amount, setAmount] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);
  const { toast } = useToast();

  function close() {
    if (loading) return;
    setOpen(false);
    setAmount("");
    setError(undefined);
  }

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
        description: "Complete the payment to add funds to your wallet.",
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

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        Fund wallet
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
        title="Fund your wallet"
        description="Add funds securely via Paystack to invest in opportunities."
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormField
            label="Amount"
            htmlFor="deposit-amount"
            required
            error={error}
            hint="Minimum deposit is ₦1,000. Funds appear once payment is confirmed."
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                ₦
              </span>
              <Input
                id="deposit-amount"
                type="number"
                min={1000}
                step="1"
                inputMode="numeric"
                placeholder="5,000"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  if (error) setError(undefined);
                }}
                aria-invalid={Boolean(error)}
                className="pl-8 text-base font-medium"
                autoFocus
                disabled={loading}
              />
            </div>
          </FormField>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Quick amounts
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => {
                const selected = Number(amount) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setAmount(String(preset));
                      setError(undefined);
                    }}
                    className={
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 " +
                      (selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background hover:bg-secondary")
                    }
                  >
                    ₦{preset.toLocaleString("en-NG")}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            <p>
              You&apos;ll be redirected to Paystack to complete this payment. Clover never sees or
              stores your card details.
            </p>
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={close} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Redirecting…
                </>
              ) : (
                <>
                  Continue to Paystack
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
