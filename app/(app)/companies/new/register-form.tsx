"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

type Partner = { email: string; units: string };

export function RegisterCompanyForm({ defaultSector, balance }: { defaultSector: string; balance: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = React.useState("");
  const [ticker, setTicker] = React.useState("");
  const [sector, setSector] = React.useState(defaultSector);
  const [description, setDescription] = React.useState("");
  const [price, setPrice] = React.useState("100");
  const [shares, setShares] = React.useState("100000");
  const [partners, setPartners] = React.useState<Partner[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = "Enter the company name.";
    if (!/^[A-Z]{3,5}$/.test(ticker)) found.ticker = "A ticker is 3 to 5 letters.";
    if (!(Number(price) >= 1)) found.price = "Enter an opening price of at least 1.";
    if (!(Number(shares) >= 1000) || Number(shares) !== Math.floor(Number(shares))) found.shares = "Issue a whole number of shares, at least 1,000.";
    const cleaned = partners.filter((partner) => partner.email.trim() || partner.units.trim());
    for (const partner of cleaned) {
      if (!/^\S+@\S+\.\S+$/.test(partner.email.trim()) || !(Number(partner.units) >= 1)) {
        found.partners = "Each partner needs an email and at least 1 share.";
        break;
      }
    }
    if (partnerUnits >= Number(shares)) found.partners = "Partners cannot hold every share. You keep the rest.";
    if (deposit > balance) found.form = `Your wallet has ${formatCurrency(balance)}. You need ${formatCurrency(deposit)} for the capital deposit.`;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const { error } = await (createClient() as unknown as Rpc).rpc("register_company", {
        p_name: name.trim(),
        p_ticker: ticker,
        p_sector: sector || "Agro",
        p_description: description.trim(),
        p_initial_price: Number(price),
        p_total_shares: Number(shares),
        p_partners: cleaned.map((partner) => ({ email: partner.email.trim(), units: Math.floor(Number(partner.units)) })),
      });
      if (error) throw new Error(error.message);
      toast({ variant: "success", title: `${ticker} registered`, description: "Your capital is deposited and your contract is ready. An admin will review the company." });
      router.push(`/trade/${ticker}`);
      router.refresh();
    } catch (error) {
      const description = error instanceof Error ? error.message : "Please try again.";
      setErrors({ form: description });
      toast({ variant: "error", title: "Could not register", description });
    } finally {
      setBusy(false);
    }
  }

  const deposit = (Number(price) || 0) * (Number(shares) || 0);
  const partnerUnits = partners.reduce((sum, partner) => sum + Math.floor(Number(partner.units) || 0), 0);
  const founderUnits = Math.max(0, (Number(shares) || 0) - partnerUnits);

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormField label="Company name" htmlFor="company-name" required error={errors.name}>
        <Input id="company-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Green Valley Agro" maxLength={60} />
      </FormField>
      <FormField label="Ticker" htmlFor="company-ticker" required error={errors.ticker} hint="3 to 5 letters. This is how traders find your company, and it cannot be changed later.">
        <Input
          id="company-ticker"
          value={ticker}
          onChange={(event) => setTicker(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5))}
          placeholder="GVAL"
          className="font-mono tracking-widest"
          autoComplete="off"
        />
      </FormField>
      <FormField label="Sector" htmlFor="company-sector">
        <Select id="company-sector" value={sector} onChange={(event) => setSector(event.target.value)}>
          <option value="">Agro</option>
          {LISTING_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Opening price per share (₦)" htmlFor="company-price" required error={errors.price}>
          <Input id="company-price" type="number" min={1} step={1} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
        </FormField>
        <FormField label="Shares to issue" htmlFor="company-shares" required error={errors.shares}>
          <Input id="company-shares" type="number" min={1000} step={1000} inputMode="numeric" value={shares} onChange={(event) => setShares(event.target.value)} />
        </FormField>
      </div>
      <section className="space-y-3 rounded-2xl bg-white/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Partners</p>
            <p className="text-xs text-muted-foreground">Optional. Give shares to partners who already have a Clover account. You keep the rest.</p>
          </div>
          {partners.length < 5 ? (
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => setPartners((list) => [...list, { email: "", units: "" }])}>
              <Plus />
              Add
            </Button>
          ) : null}
        </div>
        {partners.map((partner, index) => (
          <div key={index} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
            <Input
              type="email"
              placeholder="partner@email.com"
              value={partner.email}
              onChange={(event) => setPartners((list) => list.map((item, i) => (i === index ? { ...item, email: event.target.value } : item)))}
              aria-label={`Partner ${index + 1} email`}
            />
            <Input
              type="number"
              min={1}
              step={1}
              placeholder="Shares"
              value={partner.units}
              onChange={(event) => setPartners((list) => list.map((item, i) => (i === index ? { ...item, units: event.target.value } : item)))}
              aria-label={`Partner ${index + 1} shares`}
            />
            <Button type="button" variant="ghost" size="icon" onClick={() => setPartners((list) => list.filter((_, i) => i !== index))} aria-label="Remove partner">
              <Trash2 />
            </Button>
          </div>
        ))}
        {errors.partners ? <p className="text-sm font-medium text-destructive">{errors.partners}</p> : null}
        {deposit > 0 ? (
          <p className="text-xs text-muted-foreground">
            You hold {founderUnits.toLocaleString("en-NG")} shares ({Number(shares) > 0 ? ((founderUnits / Number(shares)) * 100).toFixed(1) : 0}%).
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-emerald-900/10 bg-emerald-50/60 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Wallet className="size-4 text-emerald-700" />
          Capital deposit
        </p>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{formatCurrency(deposit)}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Registering needs a deposit of 100% of the initial share value ({Number(shares).toLocaleString("en-NG")} shares at {formatCurrency(Number(price) || 0)}). It is taken from your wallet
          ({formatCurrency(balance)} available) and becomes the company&apos;s capital. After you register, an admin reviews the company. It goes live once approved, and the deposit is refunded if it is rejected.
        </p>
      </section>
      <FormField label="What does the company do?" htmlFor="company-description" hint="Investors read this before buying shares.">
        <Textarea id="company-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={600} />
      </FormField>
      {errors.form ? (
        <p className="text-sm font-medium text-destructive" role="alert">
          {errors.form}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : null}
        Register company
      </Button>
    </form>
  );
}
