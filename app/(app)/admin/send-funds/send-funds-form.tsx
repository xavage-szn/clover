"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { sendFunds } from "./actions";

const fieldClass =
  "w-full border-0 border-b border-black/20 bg-transparent px-0 py-2.5 text-base outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-emerald-600";

export function SendFundsForm() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<{ ok: boolean; message: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const outcome = await sendFunds({ email, amount: Number(amount), note });
    setResult(outcome);
    setBusy(false);
    if (outcome.ok) {
      setAmount("");
      setNote("");
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Their email</span>
        <input className={fieldClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required />
      </label>
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Amount (₦)</span>
        <input
          className={fieldClass}
          type="number"
          inputMode="decimal"
          min={100}
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
          required
        />
      </label>
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Note (optional)</span>
        <input className={fieldClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this for?" maxLength={120} />
      </label>
      {result ? (
        <p className={`border-l-2 pl-4 text-sm ${result.ok ? "border-emerald-500 text-emerald-800" : "border-destructive text-destructive"}`}>{result.message}</p>
      ) : null}
      <Button type="submit" disabled={busy} className="w-full rounded-full">
        {busy ? "Sending…" : "Send funds"}
      </Button>
    </form>
  );
}
