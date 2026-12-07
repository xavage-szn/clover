"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { BankSelect } from "@/components/ui/bank-select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };

export function WithdrawForm({
  available,
  defaults,
  successHref = "/portfolio?withdraw=success",
}: {
  available: number;
  defaults: { bank: string; account: string; name: string };
  successHref?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState("");
  const [bank, setBank] = React.useState(defaults.bank);
  const [account, setAccount] = React.useState(defaults.account);
  const [name, setName] = React.useState(defaults.name);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1000) return setError("The smallest withdrawal is ₦1,000.");
    if (value > available) return setError(`Your available balance is ${formatCurrency(available)}.`);
    if (bank.trim().length < 2) return setError("Enter your bank.");
    if (!/^\d{10}$/.test(account)) return setError("Enter your 10 digit account number.");
    if (name.trim().length < 2) return setError("Enter the name on the account.");

    setBusy(true);
    setError("");
    try {
      const { error: rpcError } = await (createClient() as unknown as Rpc).rpc("request_withdrawal", {
        p_amount: value,
        p_bank: bank.trim(),
        p_account: account,
        p_account_name: name.trim(),
      });
      if (rpcError) throw new Error(rpcError.message);
      router.push(successHref);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Please try again.";
      setError(message);
      toast({ variant: "error", title: "Withdrawal failed", description: message });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormField
        label="Amount"
        htmlFor="withdraw-amount"
        required
        hint={`Available to withdraw: ${formatCurrency(available)}. A 1.5% fee is taken from each withdrawal. Money held in escrow stays there.`}
      >
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">₦</span>
          <Input
            id="withdraw-amount"
            type="number"
            min={1000}
            max={available}
            step={100}
            inputMode="decimal"
            className="h-14 pl-9 text-xl font-semibold"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError("");
            }}
          />
        </div>
      </FormField>
      <button
        type="button"
        className="-mt-2 text-xs font-semibold text-emerald-700 hover:underline"
        onClick={() => setAmount(String(Math.floor(available)))}
      >
        Withdraw everything available
      </button>

      <FormField label="Bank" htmlFor="withdraw-bank" required>
        <BankSelect id="withdraw-bank" value={bank} onChange={setBank} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Account number" htmlFor="withdraw-account" required>
          <Input
            id="withdraw-account"
            inputMode="numeric"
            maxLength={10}
            placeholder="0123456789"
            value={account}
            onChange={(event) => setAccount(event.target.value.replace(/\D/g, ""))}
          />
        </FormField>
        <FormField label="Account name" htmlFor="withdraw-name" required>
          <Input id="withdraw-name" autoComplete="off" placeholder="Name on the account" value={name} onChange={(event) => setName(event.target.value)} />
        </FormField>
      </div>

      {error ? (
        <p className="flex items-start gap-2 text-sm font-medium text-destructive" role="alert">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={busy || available < 1000}>
        {busy ? <Loader2 className="animate-spin" /> : null}
        {busy ? "Sending…" : "Withdraw"}
      </Button>
    </form>
  );
}
