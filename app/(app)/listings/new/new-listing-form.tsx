"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { FundingModel } from "@/lib/types";
import { listingSchema } from "@/lib/validations";

type FormState = {
  title: string;
  description: string;
  category: string;
  location: string;
  funding_model: FundingModel;
  amount_requested: string;
  equity_offered: string;
  fixed_gain_rate: string;
  duration_months: string;
  target_date: string;
};

const INITIAL_FORM: FormState = {
  title: "",
  description: "",
  category: "",
  location: "",
  funding_model: "equity",
  amount_requested: "",
  equity_offered: "",
  fixed_gain_rate: "",
  duration_months: "12",
  target_date: "",
};

export function NewListingForm({ userId }: { userId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = React.useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [submitting, setSubmitting] = React.useState(false);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const parsed = listingSchema.safeParse({
      title: form.title,
      description: form.description,
      category: form.category,
      location: form.location,
      funding_model: form.funding_model,
      amount_requested: form.amount_requested,
      equity_offered:
        form.funding_model === "equity" && form.equity_offered !== ""
          ? form.equity_offered
          : null,
      fixed_gain_rate:
        form.funding_model === "fixed_gain" && form.fixed_gain_rate !== ""
          ? form.fixed_gain_rate
          : null,
      duration_months: form.duration_months,
      target_date: form.target_date || null,
    });

    if (!parsed.success) {
      setErrors(parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>);
      toast({
        variant: "error",
        title: "Check the highlighted fields",
        description: "A few details need attention before this listing can be submitted.",
      });
      return;
    }

    setSubmitting(true);
    const values = parsed.data;
    const supabase = createClient();
    const listingsTable = supabase.from("listings") as unknown as {
      insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    };
    const { error } = await listingsTable.insert({
      farmer_id: userId,
      title: values.title,
      description: values.description,
      category: values.category,
      location: values.location,
      funding_model: values.funding_model,
      amount_requested: values.amount_requested,
      equity_offered: values.funding_model === "equity" ? values.equity_offered : null,
      fixed_gain_rate: values.funding_model === "fixed_gain" ? values.fixed_gain_rate : null,
      duration_months: values.duration_months,
      target_date: values.target_date || null,
      status: "pending_review",
    });
    setSubmitting(false);

    if (error) {
      toast({
        variant: "error",
        title: "Could not submit listing",
        description: error.message,
      });
      return;
    }

    toast({
      variant: "success",
      title: "Opportunity submitted",
      description: "We will review it and publish it to the marketplace once approved.",
    });
    router.push("/my-listings");
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={handleSubmit} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>Opportunity details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <FormField
              label="Title"
              htmlFor="listing-title"
              required
              error={errors.title?.[0]}
              hint="A short, specific title helps investors understand the project at a glance."
            >
              <Input
                id="listing-title"
                value={form.title}
                onChange={(event) => update("title", event.target.value)}
                placeholder="e.g. Expanding maize production in Kaduna"
                maxLength={90}
                aria-invalid={Boolean(errors.title)}
              />
            </FormField>

            <FormField
              label="Description"
              htmlFor="listing-description"
              required
              error={errors.description?.[0]}
              hint={`${form.description.length}/2000 characters · explain the farm, the use of funds, and the risks.`}
            >
              <Textarea
                id="listing-description"
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="Describe your operation, what the investment will fund, and the expected timeline…"
                rows={7}
                maxLength={2000}
                aria-invalid={Boolean(errors.description)}
              />
            </FormField>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Category"
                htmlFor="listing-category"
                required
                error={errors.category?.[0]}
              >
                <Select
                  id="listing-category"
                  value={form.category}
                  onChange={(event) => update("category", event.target.value)}
                  placeholder="Select a category"
                  aria-invalid={Boolean(errors.category)}
                >
                  {LISTING_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField
                label="Farm location"
                htmlFor="listing-location"
                required
                error={errors.location?.[0]}
              >
                <Input
                  id="listing-location"
                  value={form.location}
                  onChange={(event) => update("location", event.target.value)}
                  placeholder="e.g. Zaria, Kaduna State"
                  aria-invalid={Boolean(errors.location)}
                />
              </FormField>
            </div>

            <Separator />

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Funding model"
                htmlFor="funding-model"
                required
                error={errors.funding_model?.[0]}
              >
                <Select
                  id="funding-model"
                  value={form.funding_model}
                  onChange={(event) =>
                    update("funding_model", event.target.value as FundingModel)
                  }
                >
                  <option value="equity">Equity — share ownership</option>
                  <option value="fixed_gain">Fixed gain — agreed rate</option>
                </Select>
              </FormField>

              <FormField
                label="Amount requested"
                htmlFor="amount-requested"
                required
                error={errors.amount_requested?.[0]}
                hint="Minimum ₦1,000"
              >
                <Input
                  id="amount-requested"
                  type="number"
                  min={1000}
                  step="100"
                  inputMode="numeric"
                  value={form.amount_requested}
                  onChange={(event) => update("amount_requested", event.target.value)}
                  placeholder="500000"
                  aria-invalid={Boolean(errors.amount_requested)}
                />
              </FormField>
            </div>

            {form.funding_model === "equity" ? (
              <div className="sm:max-w-xs">
                <FormField
                  label="Equity offered (%)"
                  htmlFor="equity-offered"
                  required
                  error={errors.equity_offered?.[0]}
                  hint="The percentage of your business you are offering investors."
                >
                  <Input
                    id="equity-offered"
                    type="number"
                    min={1}
                    max={80}
                    step="0.5"
                    value={form.equity_offered}
                    onChange={(event) => update("equity_offered", event.target.value)}
                    placeholder="20"
                    aria-invalid={Boolean(errors.equity_offered)}
                  />
                </FormField>
              </div>
            ) : (
              <div className="sm:max-w-xs">
                <FormField
                  label="Fixed gain rate (%)"
                  htmlFor="fixed-gain-rate"
                  required
                  error={errors.fixed_gain_rate?.[0]}
                  hint="The agreed return rate paid on invested capital."
                >
                  <Input
                    id="fixed-gain-rate"
                    type="number"
                    min={1}
                    max={100}
                    step="0.5"
                    value={form.fixed_gain_rate}
                    onChange={(event) => update("fixed_gain_rate", event.target.value)}
                    placeholder="12"
                    aria-invalid={Boolean(errors.fixed_gain_rate)}
                  />
                </FormField>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Duration (months)"
                htmlFor="duration-months"
                required
                error={errors.duration_months?.[0]}
              >
                <Input
                  id="duration-months"
                  type="number"
                  min={1}
                  max={60}
                  value={form.duration_months}
                  onChange={(event) => update("duration_months", event.target.value)}
                  aria-invalid={Boolean(errors.duration_months)}
                />
              </FormField>

              <FormField
                label="Target date"
                htmlFor="target-date"
                error={errors.target_date?.[0]}
                hint="Optional — when you expect to reach this goal."
              >
                <Input
                  id="target-date"
                  type="date"
                  value={form.target_date}
                  onChange={(event) => update("target_date", event.target.value)}
                  aria-invalid={Boolean(errors.target_date)}
                />
              </FormField>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" /> : null}
                {submitting ? "Submitting…" : "Submit for review"}
              </Button>
              <Button asChild type="button" variant="ghost">
                <Link href="/my-listings">Cancel</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-lg border bg-secondary/30 p-4 text-xs leading-relaxed text-muted-foreground">
          <p className="mb-1.5 font-medium text-foreground">
            Before you submit
          </p>
          Listings are reviewed for accuracy and compliance. Funds are only released after
          investors approve a disbursement proposal.
        </div>
      </div>
    </div>
  );
}
