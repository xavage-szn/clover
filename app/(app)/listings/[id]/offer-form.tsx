"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { requestBotReply } from "@/components/offers/bot-watcher";
import { ArrowRight, CircleAlert, Info, Loader2, MessageSquareText, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { FundingModel, ListingStatus } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { offerSchema } from "@/lib/validations";

type CreateOfferRpc = {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: any; error: { message: string } | null }>;
};

export type OfferFormProps = {
  listingId: string;
  farmerId: string;
  status: ListingStatus;
  userId: string | null;
  fundingModel: FundingModel;
  equityOffered: number | null;
  fixedGainRate: number | null;
  durationMonths: number;
  amountRequested: number;
  farmerName: string;
};

export function OfferForm({
  listingId,
  farmerId,
  status,
  userId,
  fundingModel,
  equityOffered,
  fixedGainRate,
  durationMonths,
  amountRequested,
  farmerName,
}: OfferFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [amount, setAmount] = React.useState("");
  const [equity, setEquity] = React.useState(equityOffered === null ? "" : String(equityOffered));
  const [gain, setGain] = React.useState(fixedGainRate === null ? "" : String(fixedGainRate));
  const [duration, setDuration] = React.useState(String(durationMonths));
  const [message, setMessage] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const requestedTerms = [
    formatCurrency(amountRequested),
    fundingModel === "equity"
      ? `${equityOffered ?? 0}% equity`
      : `${fixedGainRate ?? 0}% fixed gain`,
    `${durationMonths} months`,
  ].join(" · ");

  function clearField(field: string) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const parsed = offerSchema.safeParse({
      listing_id: listingId,
      amount,
      equity_offered: fundingModel === "equity" ? equity : null,
      fixed_gain_rate: fundingModel === "fixed_gain" ? gain : null,
      duration_months: duration,
      message,
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        const field = String(issue.path[0] ?? "form");
        if (!fieldErrors[field]) fieldErrors[field] = issue.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const rpc = supabase as unknown as CreateOfferRpc;
      const { data, error: rpcError } = await rpc.rpc("create_offer", {
        p_listing_id: listingId,
        p_amount: parsed.data.amount,
        p_equity_offered: parsed.data.equity_offered ?? null,
        p_fixed_gain_rate: parsed.data.fixed_gain_rate ?? null,
        p_duration_months: parsed.data.duration_months,
        p_message: parsed.data.message,
      });
      if (rpcError) throw new Error(rpcError.message);
      if (!data) throw new Error("The offer could not be created.");

      toast({
        variant: "success",
        title: "Offer sent",
        description: `${formatCurrency(parsed.data.amount)} is reserved in escrow while ${farmerName} reviews.`,
      });
      requestBotReply(String(data));
      router.push(`/offers/${String(data)}`);
      router.refresh();
    } catch (err) {
      const description = err instanceof Error ? err.message : "Please try again.";
      setErrors({ form: description });
      toast({ variant: "error", title: "Offer not sent", description });
    } finally {
      setSubmitting(false);
    }
  }

  if (!userId) {
    return (
      <Card className="bg-white/90 backdrop-blur-sm">
        <CardHeader>
          <CardTitle>Make an offer</CardTitle>
          <CardDescription>Sign in to negotiate terms directly with the farmer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button asChild className="w-full">
            <Link href={`/signin?next=${encodeURIComponent(`/listings/${listingId}`)}`}>
              Sign in to make an offer
              <ArrowRight />
            </Link>
          </Button>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            New to Clover? Create an investor account and fund your wallet before making an offer.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (userId === farmerId) {
    return (
      <Card className="bg-white/90 backdrop-blur-sm">
        <CardHeader>
          <CardTitle>This is your opportunity</CardTitle>
          <CardDescription>You cannot make an investment offer on your own listing.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="w-full bg-white">
            <Link href="/my-listings">Manage my opportunities</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (status !== "active") {
    return (
      <Card className="bg-white/90 backdrop-blur-sm">
        <CardHeader>
          <CardTitle>Offers are closed</CardTitle>
          <CardDescription>
            This opportunity is currently {status.replace(/_/g, " ")} and is not open for new offers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="w-full bg-white">
            <Link href="/listings">Browse other opportunities</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-white/90 backdrop-blur-sm">
      <CardHeader>
        <CardTitle>Make an offer</CardTitle>
        <CardDescription>
          Agree on terms with {farmerName}. Funds are reserved in escrow until the offer is accepted
          or rejected.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="rounded-md border border-black/10 bg-secondary/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <MessageSquareText className="size-3.5" />
              Farmer&apos;s requested terms
            </p>
            {requestedTerms}
          </div>

          <FormField
            label="Your offer amount"
            htmlFor="offer-amount"
            required
            error={errors.amount}
            hint={`Minimum ${formatCurrency(1000)}. You can offer more than the amount requested.`}
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
              <Input
                id="offer-amount"
                type="number"
                min={1000}
                step={1000}
                inputMode="numeric"
                placeholder={String(Math.max(1000, amountRequested))}
                className="pl-7"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  clearField("amount");
                }}
                aria-invalid={Boolean(errors.amount)}
              />
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            {fundingModel === "equity" ? (
              <FormField
                label="Equity you want (%)"
                htmlFor="offer-equity"
                required
                error={errors.equity_offered}
                hint={`Farmer asked for ${equityOffered ?? 0}%.`}
              >
                <Input
                  id="offer-equity"
                  type="number"
                  min={1}
                  max={80}
                  step={0.5}
                  value={equity}
                  onChange={(event) => {
                    setEquity(event.target.value);
                    clearField("equity_offered");
                  }}
                  aria-invalid={Boolean(errors.equity_offered)}
                />
              </FormField>
            ) : (
              <FormField
                label="Fixed gain (%)"
                htmlFor="offer-gain"
                required
                error={errors.fixed_gain_rate}
                hint={`Farmer offered ${fixedGainRate ?? 0}%.`}
              >
                <Input
                  id="offer-gain"
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={gain}
                  onChange={(event) => {
                    setGain(event.target.value);
                    clearField("fixed_gain_rate");
                  }}
                  aria-invalid={Boolean(errors.fixed_gain_rate)}
                />
              </FormField>
            )}

            <FormField
              label="Duration (months)"
              htmlFor="offer-duration"
              required
              error={errors.duration_months}
              hint={`Farmer proposed ${durationMonths} months.`}
            >
              <Input
                id="offer-duration"
                type="number"
                min={1}
                max={60}
                step={1}
                value={duration}
                onChange={(event) => {
                  setDuration(event.target.value);
                  clearField("duration_months");
                }}
                aria-invalid={Boolean(errors.duration_months)}
              />
            </FormField>
          </div>

          <FormField
            label="Message to the farmer"
            htmlFor="offer-message"
            required
            error={errors.message}
            hint="Explain why these terms work for both of you."
          >
            <Textarea
              id="offer-message"
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                clearField("message");
              }}
              placeholder="I can commit this amount for…"
              maxLength={1000}
              aria-invalid={Boolean(errors.message)}
            />
          </FormField>

          {errors.form ? (
            <p className="flex items-start gap-2 text-sm font-medium text-destructive" role="alert">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {errors.form}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <Wallet />}
            {submitting ? "Sending offer…" : "Send offer"}
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            The amount is held in escrow and returned to your wallet if the farmer rejects the offer.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
