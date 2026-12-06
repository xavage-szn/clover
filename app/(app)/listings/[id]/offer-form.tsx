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
import { formatCurrency, formatRuntime } from "@/lib/utils";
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
  durationMinutes: number;
  sharePrice: number;
  amountRequested: number;
  amountRaised: number;
  /** Equity only: the stake already sold, in percent. */
  stakeSold: number;
  /** The most one investor can hold in this project, as a percent of its ask. */
  investorLimitPct: number;
  /** What this investor can still add, after the project's remaining need and their own limit. */
  allowance: number;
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
  durationMinutes,
  sharePrice,
  amountRequested,
  amountRaised,
  stakeSold,
  investorLimitPct,
  allowance,
  farmerName,
}: OfferFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [amount, setAmount] = React.useState("");
  const [equity, setEquity] = React.useState("");
  const [stakeTouched, setStakeTouched] = React.useState(false);
  const [gain, setGain] = React.useState(fixedGainRate === null ? "" : String(fixedGainRate));
  const [message, setMessage] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const stillNeeded = Math.max(0, amountRequested - amountRaised);
  const limited = investorLimitPct < 100;
  // The most this investor can offer: what the project still needs, or their own share limit.
  const totalStake = equityOffered ?? 0;
  const stakeLeft = Math.max(0, totalStake - stakeSold);
  // Equity can also run out of stake before it runs out of money.
  const stakeMoneyLeft = fundingModel === "equity" && totalStake > 0 ? (stakeLeft / totalStake) * amountRequested : Number.POSITIVE_INFINITY;
  const remaining = Math.max(0, Math.min(stillNeeded, allowance, stakeMoneyLeft));
  // Straight pro-rata stake for the amount typed, until the investor asks for something different.
  const proRataStake =
    fundingModel === "equity" && amountRequested > 0 && Number(amount) > 0
      ? Math.round((Math.min(Number(amount), remaining || Number(amount)) / amountRequested) * totalStake * 1000) / 1000
      : 0;
  const stakeValue = stakeTouched ? equity : proRataStake > 0 ? String(proRataStake) : "";
  const returnIfAgreed =
    fundingModel === "equity" && Number(amount) > 0 && Number(stakeValue) > 0
      ? Number(amount) * (1 + Number(stakeValue) / 100)
      : 0;
  const shareCount = Number(amount) > 0 && sharePrice > 0 ? Math.min(Number(amount), remaining) / sharePrice : 0;

  const requestedTerms = [
    `${formatCurrency(stillNeeded)} still needed`,
    fundingModel === "shares"
      ? `${formatCurrency(sharePrice)} per share, dividends on profit`
      : fundingModel === "equity"
        ? `${totalStake}% stake for ${formatCurrency(amountRequested)} (${stakeLeft}% left)`
        : `${fixedGainRate ?? 0}% loan gain`,
    `runs ${formatRuntime(durationMinutes)}`,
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
      equity_offered: fundingModel === "equity" ? stakeValue : null,
      fixed_gain_rate: fundingModel === "fixed_gain" ? gain : null,
      duration_months: durationMonths,
      message,
    });

    if (parsed.success && fundingModel === "equity" && Number(parsed.data.equity_offered ?? 0) > stakeLeft + 0.0005) {
      setErrors({ equity_offered: `Only ${stakeLeft}% of the stake is left to sell.` });
      return;
    }

    if (parsed.success && parsed.data.amount > remaining + 0.01) {
      setErrors({
        amount:
          allowance < stillNeeded
            ? `One investor can hold at most ${investorLimitPct}% of a project. You can offer up to ${formatCurrency(remaining)}.`
            : fundingModel === "equity" && stakeMoneyLeft < stillNeeded
              ? `Only ${stakeLeft}% of the stake is left, which is ${formatCurrency(remaining)} at the asking price.`
              : `This project only needs ${formatCurrency(remaining)} more.`,
      });
      return;
    }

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
      router.push(`/messages/${String(data)}`);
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

  if (status === "active" && remaining < 1000) {
    return (
      <Card className="bg-white/90 backdrop-blur-sm">
        <CardHeader>
          <CardTitle>You have reached the limit</CardTitle>
          <CardDescription>
            One investor can hold at most {investorLimitPct}% of a project, so other investors can join. You can
            invest in other opportunities.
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
            hint={
              fundingModel === "shares" && shareCount > 0
                ? `About ${shareCount.toLocaleString("en-NG", { maximumFractionDigits: 2 })} shares. Up to ${formatCurrency(remaining)}.`
                : `Minimum ${formatCurrency(1000)}. Up to ${formatCurrency(remaining)}${limited ? ` (one investor can hold at most ${investorLimitPct}% of what is for sale)` : ""}.`
            }
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
              <Input
                id="offer-amount"
                type="number"
                min={1000}
                max={remaining}
                step={1000}
                inputMode="numeric"
                placeholder={String(Math.max(1000, Math.round(remaining)))}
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

          {fundingModel === "shares" ? (
            <p className="rounded-md border border-black/10 bg-secondary/40 p-3 text-xs leading-relaxed text-muted-foreground">
              Shares are priced at {formatCurrency(sharePrice)} each. Shareholders receive dividends whenever the
              project adds profit, and the value of every share moves with the project&apos;s funds.
            </p>
          ) : (
            <div className="grid gap-4">
              {fundingModel === "equity" ? (
                <FormField
                  label="Stake you want for this amount (%)"
                  htmlFor="offer-equity"
                  required
                  error={errors.equity_offered}
                  hint={`The farmer sells ${totalStake}% for ${formatCurrency(amountRequested)}, ${stakeLeft}% is left. ${
                    proRataStake > 0 ? `The proportional stake for your amount is ${proRataStake}%. ` : ""
                  }${
                    returnIfAgreed > 0
                      ? `If agreed you receive ${formatCurrency(returnIfAgreed)} when the project completes: your money plus ${stakeValue}% of it.`
                      : "At completion you receive your money back plus the stake percentage of it."
                  }`}
                >
                  <Input
                    id="offer-equity"
                    type="number"
                    min={0.1}
                    max={stakeLeft || 80}
                    step={0.1}
                    value={stakeValue}
                    onChange={(event) => {
                      setEquity(event.target.value);
                      setStakeTouched(true);
                      clearField("equity_offered");
                    }}
                    aria-invalid={Boolean(errors.equity_offered)}
                  />
                </FormField>
              ) : (
                <FormField
                  label="Loan gain (%)"
                  htmlFor="offer-gain"
                  required
                  error={errors.fixed_gain_rate}
                  hint={`Farmer offered ${fixedGainRate ?? 0}%, paid with your principal at maturity.`}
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
            </div>
          )}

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
