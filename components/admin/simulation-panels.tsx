"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { floodBotsAction, updateSettingsAction } from "@/app/(app)/admin/platform-actions";
import type { PlatformSettings } from "@/lib/types";

function NumberField({
  id,
  label,
  hint,
  value,
  onChange,
  max,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
}) {
  return (
    <FormField label={label} htmlFor={id} hint={hint}>
      <Input id={id} type="number" inputMode="numeric" min={0} max={max} value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}

/** Minimum and maximum project duration, and how long a raise may stay open. */
export function LimitsForm({ settings }: { settings: PlatformSettings }) {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = React.useState({
    min_runtime_minutes: String(settings.min_runtime_minutes),
    max_runtime_minutes: String(settings.max_runtime_minutes),
    min_funding_minutes: String(settings.min_funding_minutes),
    max_funding_minutes: String(settings.max_funding_minutes),
    max_investor_share_pct: String(settings.max_investor_share_pct),
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await updateSettingsAction({
        min_runtime_minutes: Number(values.min_runtime_minutes),
        max_runtime_minutes: Number(values.max_runtime_minutes),
        min_funding_minutes: Number(values.min_funding_minutes),
        max_funding_minutes: Number(values.max_funding_minutes),
        max_investor_share_pct: Number(values.max_investor_share_pct),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Limits saved", description: result.message, variant: "success" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField id="min-runtime" label="Shortest project (minutes)" hint="Projects cannot run for less than this." value={values.min_runtime_minutes} onChange={set("min_runtime_minutes")} />
        <NumberField id="max-runtime" label="Longest project (minutes)" hint="Up to 10080 (7 days)." value={values.max_runtime_minutes} onChange={set("max_runtime_minutes")} max={10080} />
        <NumberField id="min-funding" label="Shortest raise window (minutes)" hint="Fastest time a raise may be open." value={values.min_funding_minutes} onChange={set("min_funding_minutes")} />
        <NumberField id="max-funding" label="Longest raise window (minutes)" hint="Raises still open after this are closed and refunded." value={values.max_funding_minutes} onChange={set("max_funding_minutes")} />
        <NumberField id="max-share" label="Most one investor can hold (% of the ask)" hint="40 means at least 3 investors are needed to fill a raise." value={values.max_investor_share_pct} onChange={set("max_investor_share_pct")} max={100} />
      </div>
      {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Save />}
        {busy ? "Saving…" : "Save limits"}
      </Button>
    </form>
  );
}

/** Adds a burst of demo bots and opportunities so the market looks busy straight away. */
export function FloodForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = React.useState({ investors: "10", farmers: "5", listings: "8" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));

  async function flood(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await floodBotsAction({
        investors: Number(values.investors),
        farmers: Number(values.farmers),
        listings: Number(values.listings),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Market flooded", description: result.message, variant: "success" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={flood} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField id="flood-investors" label="Bot investors" hint="Up to 40" value={values.investors} onChange={set("investors")} max={40} />
        <NumberField id="flood-farmers" label="Bot farmers" hint="Up to 40" value={values.farmers} onChange={set("farmers")} max={40} />
        <NumberField id="flood-listings" label="New opportunities" hint="Up to 30" value={values.listings} onChange={set("listings")} max={30} />
      </div>
      {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Bot />}
        {busy ? "Adding bots… this can take a minute" : "Flood the market"}
      </Button>
    </form>
  );
}
