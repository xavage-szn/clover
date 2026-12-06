"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { requestBotReply } from "@/components/offers/bot-watcher";
import { Check, CircleAlert, Loader2, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { FundingModel, OfferStatus } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";
import { offerResponseSchema } from "@/lib/validations";

type OfferRpc = {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: any; error: { message: string } | null }>;
};

type Action = "accept" | "reject" | "counter";

export type OfferTerms = {
  amount: number;
  equityOffered: number | null;
  fixedGainRate: number | null;
  durationMonths: number;
};

export type OfferResponsePanelProps = {
  offerId: string;
  status: OfferStatus;
  /** True when the signed-in user is the farmer on this offer. */
  isFarmer: boolean;
  /** False for admins who are only observing a negotiation. */
  canAct: boolean;
  fundingModel: FundingModel;
  currentTerms: OfferTerms;
  /** True when your own proposal is the latest one, so you wait for the other side to answer it. */
  waitingOnOther?: boolean;
};

const statusVariants: Record<string, "warning" | "default" | "success" | "destructive" | "secondary"> = {
  pending: "warning",
  countered: "default",
  accepted: "success",
  rejected: "destructive",
};

export function OfferStatusPill({
  status,
  className,
}: {
  status: OfferStatus | string;
  className?: string;
}) {
  return (
    <Badge variant={statusVariants[status] ?? "secondary"} className={className}>
      {status.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())}
    </Badge>
  );
}

export function OfferResponsePanel({
  offerId,
  status,
  isFarmer,
  canAct,
  fundingModel,
  currentTerms,
  waitingOnOther = false,
}: OfferResponsePanelProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [message, setMessage] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [amount, setAmount] = React.useState(String(currentTerms.amount));
  const [equity, setEquity] = React.useState(
    currentTerms.equityOffered === null ? "" : String(currentTerms.equityOffered)
  );
  const [gain, setGain] = React.useState(
    currentTerms.fixedGainRate === null ? "" : String(currentTerms.fixedGainRate)
  );
  const [duration, setDuration] = React.useState(String(currentTerms.durationMonths));
  const [counterMessage, setCounterMessage] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<Action | null>(null);

  const isOpen = status === "pending" || status === "countered";
  if (!canAct || !isOpen) return null;

  async function submitAction(
    action: Action,
    values: { amount: string; equity: string; gain: string; duration: string; message: string }
  ) {
    setError(null);

    const isCounter = action === "counter";
    const parsed = offerResponseSchema.safeParse({
      offer_id: offerId,
      action,
      amount: isCounter ? values.amount : currentTerms.amount,
      equity_offered: isCounter
        ? fundingModel === "equity" && values.equity.trim() !== ""
          ? values.equity
          : null
        : currentTerms.equityOffered,
      fixed_gain_rate: isCounter
        ? fundingModel === "fixed_gain" && values.gain.trim() !== ""
          ? values.gain
          : null
        : currentTerms.fixedGainRate,
      duration_months: isCounter ? values.duration : currentTerms.durationMonths,
      message: values.message.trim() || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the details you entered.");
      return;
    }
    if (isCounter && (parsed.data.message ?? "").trim().length < 2) {
      setError("Add a short message explaining your updated terms.");
      return;
    }

    setBusy(action);
    try {
      const supabase = createClient();
      const rpc = supabase as unknown as OfferRpc;
      const { error: rpcError } = await rpc.rpc("respond_offer", {
        p_offer_id: offerId,
        p_action: action,
        p_amount: parsed.data.amount ?? null,
        p_equity_offered: parsed.data.equity_offered ?? null,
        p_fixed_gain_rate: parsed.data.fixed_gain_rate ?? null,
        p_duration_months: parsed.data.duration_months ?? null,
        p_message: parsed.data.message ?? null,
      });
      if (rpcError) throw new Error(rpcError.message);

      toast({
        variant: "success",
        title: action === "accept" ? "Offer accepted" : action === "reject" ? "Offer rejected" : "Terms updated",
        description:
          action === "accept"
            ? "The investment is recorded and funds stay in the farmer's escrow."
            : action === "reject"
              ? "The reserved funds were returned to the investor's wallet."
              : "Your updated terms were sent to the other party.",
      });
      setDialogOpen(false);
      setMessage("");
      setCounterMessage("");
      // A bot farmer answers an investor's updated terms automatically.
      if (action === "counter" && !isFarmer) requestBotReply(offerId);
      router.refresh();
    } catch (err) {
      const description = err instanceof Error ? err.message : "Please try again.";
      setError(description);
      toast({ variant: "error", title: "Could not update this offer", description });
    } finally {
      setBusy(null);
    }
  }

  // You can accept what the other side proposed, never your own latest proposal.
  const showAccept = !waitingOnOther;

  return (
    <Card className="bg-white/90 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="text-lg">
          {waitingOnOther ? "Waiting for a reply" : isFarmer ? "Respond to this offer" : "Continue the negotiation"}
        </CardTitle>
        <CardDescription>
          {waitingOnOther
            ? "Your latest terms are with the other side. You can still adjust them or withdraw while you wait."
            : isFarmer
              ? "Accept the terms, suggest different terms, or reject the offer."
              : status === "countered"
              ? "The farmer proposed new terms. You can accept them or send another adjustment."
              : "You can adjust the amount, return or terms while the farmer reviews."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField
          label="Message"
          htmlFor="offer-response-message"
          hint="Optional for acceptance or rejection. Add a note to explain an adjustment."
        >
          <Textarea
            id="offer-response-message"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setError(null);
            }}
            placeholder="Write a note to the other party…"
            maxLength={1000}
          />
        </FormField>

        {error ? (
          <p className="flex items-start gap-2 text-sm text-destructive" role="alert">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {showAccept ? (
            <Button
              type="button"
              onClick={() => submitAction("accept", {
                amount: String(currentTerms.amount),
                equity: currentTerms.equityOffered === null ? "" : String(currentTerms.equityOffered),
                gain: currentTerms.fixedGainRate === null ? "" : String(currentTerms.fixedGainRate),
                duration: String(currentTerms.durationMonths),
                message,
              })}
              disabled={busy !== null}
            >
              {busy === "accept" ? <Loader2 className="animate-spin" /> : <Check />}
              {busy === "accept" ? "Accepting…" : isFarmer ? "Accept offer" : "Accept farmer's terms"}
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            className="bg-white"
            onClick={() => {
              setError(null);
              setAmount(String(currentTerms.amount));
              setEquity(currentTerms.equityOffered === null ? "" : String(currentTerms.equityOffered));
              setGain(currentTerms.fixedGainRate === null ? "" : String(currentTerms.fixedGainRate));
              setDuration(String(currentTerms.durationMonths));
              setCounterMessage(message);
              setDialogOpen(true);
            }}
            disabled={busy !== null}
          >
            <SlidersHorizontal />
            Adjust terms
          </Button>

          {isFarmer ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => submitAction("reject", {
                amount: String(currentTerms.amount),
                equity: currentTerms.equityOffered === null ? "" : String(currentTerms.equityOffered),
                gain: currentTerms.fixedGainRate === null ? "" : String(currentTerms.fixedGainRate),
                duration: String(currentTerms.durationMonths),
                message,
              })}
              disabled={busy !== null}
            >
              {busy === "reject" ? <Loader2 className="animate-spin" /> : <X />}
              Reject offer
            </Button>
          ) : null}
        </div>

        {isFarmer ? (
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
            Rejecting is final: the reserved funds are returned to the investor&apos;s wallet immediately.
          </p>
        ) : null}

        <Dialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title="Adjust these terms"
          description="Send a counter-offer with the amount, return and duration you want."
        >
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submitAction("counter", { amount, equity, gain, duration, message: counterMessage });
            }}
          >
            <FormField label="Offer amount" htmlFor="counter-amount" required>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
                <Input
                  id="counter-amount"
                  type="number"
                  min={1000}
                  step={1000}
                  inputMode="numeric"
                  className="pl-7"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </div>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              {fundingModel === "equity" ? (
                <FormField label="Equity offered (%)" htmlFor="counter-equity" required>
                  <Input
                    id="counter-equity"
                    type="number"
                    min={1}
                    max={80}
                    step={0.5}
                    value={equity}
                    onChange={(event) => setEquity(event.target.value)}
                  />
                </FormField>
              ) : (
                <FormField label="Fixed gain (%)" htmlFor="counter-gain" required>
                  <Input
                    id="counter-gain"
                    type="number"
                    min={1}
                    max={100}
                    step={0.5}
                    value={gain}
                    onChange={(event) => setGain(event.target.value)}
                  />
                </FormField>
              )}
              <FormField label="Duration (months)" htmlFor="counter-duration" required>
                <Input
                  id="counter-duration"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                />
              </FormField>
            </div>

            <FormField
              label="Message"
              htmlFor="counter-message"
              required
              hint="Tell the other party why you changed the terms."
            >
              <Textarea
                id="counter-message"
                value={counterMessage}
                onChange={(event) => setCounterMessage(event.target.value)}
                placeholder="I can agree to these terms if…"
                maxLength={1000}
              />
            </FormField>

            <p className="text-xs text-muted-foreground">
              Current agreed reference: {formatCurrency(currentTerms.amount)} ·{" "}
              {currentTerms.equityOffered !== null
                ? `${currentTerms.equityOffered}% equity`
                : currentTerms.fixedGainRate !== null
                  ? `${currentTerms.fixedGainRate}% fixed gain`
                  : "return terms to confirm"}{" "}
              · {currentTerms.durationMonths} months
            </p>

            {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}

            <div className={cn("flex justify-end gap-2")}>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={busy !== null}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy !== null}>
                {busy === "counter" ? <Loader2 className="animate-spin" /> : null}
                {busy === "counter" ? "Sending…" : "Send counter-offer"}
              </Button>
            </div>
          </form>
        </Dialog>
      </CardContent>
    </Card>
  );
}
