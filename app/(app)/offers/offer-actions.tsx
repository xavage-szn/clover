"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Loader2, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { FundingModel, OfferStatus } from "@/lib/types";

import { offerResponseSchema } from "@/lib/validations";

type OfferRpc = {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: any; error: { message: string } | null }>;
};

type Action = "accept" | "reject";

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
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<Action | null>(null);

  const isOpen = status === "pending" || status === "countered";
  if (!canAct || !isOpen) return null;

  async function submitAction(
    action: Action,
    values: { amount: string; equity: string; gain: string; duration: string; message: string }
  ) {
    setError(null);

    const parsed = offerResponseSchema.safeParse({
      offer_id: offerId,
      action,
      amount: currentTerms.amount,
      equity_offered: currentTerms.equityOffered,
      fixed_gain_rate: currentTerms.fixedGainRate,
      duration_months: currentTerms.durationMonths,
      message: values.message.trim() || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the details you entered.");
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
        title: action === "accept" ? "Offer accepted" : "Offer rejected",
        description:
          action === "accept"
            ? "The deal is recorded and your contract is ready."
            : "The reserved funds were returned to the investor's wallet.",
      });
      setMessage("");
      router.push(`/messages/${offerId}`);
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
  void fundingModel;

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
          hint="Optional. Add a note for the other party."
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

          <Button asChild variant="outline" className="bg-white" disabled={busy !== null}>
            <Link href={`/offers/${offerId}/adjust`}>
              <SlidersHorizontal />
              Adjust terms
            </Link>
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

      </CardContent>
    </Card>
  );
}
