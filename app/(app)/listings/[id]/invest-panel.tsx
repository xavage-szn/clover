"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, Info, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { ListingStatus } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { investmentSchema } from "@/lib/validations";

type InvestRpc = {
  rpc: (
    name: "invest",
    args: { p_listing_id: string; p_amount: number }
  ) => Promise<{ data: string | null; error: { message: string } | null }>;
};

export function InvestPanel({
  listingId,
  farmerId,
  status,
  userId,
  amountRequested,
  amountRaised,
}: {
  listingId: string;
  farmerId: string;
  status: ListingStatus;
  userId: string | null;
  amountRequested: number;
  amountRaised: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState("");
  const [balance, setBalance] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const remaining = Math.max(0, amountRequested - amountRaised);

  React.useEffect(() => {
    if (!userId) return;
    let active = true;
    const supabase = createClient();
    supabase
      .from("wallets")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        const wallet = data as unknown as { balance: number } | null;
        if (active && wallet) setBalance(Number(wallet.balance));
      });
    return () => {
      active = false;
    };
  }, [userId, submitting]);

  async function handleInvest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = investmentSchema.safeParse({ listing_id: listingId, amount });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid amount");
      return;
    }
    if (parsed.data.amount > remaining) {
      setError(`Only ${formatCurrency(remaining)} is still needed for this opportunity.`);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const rpc = supabase as unknown as InvestRpc;
      const { error: rpcError } = await rpc.rpc("invest", {
        p_listing_id: listingId,
        p_amount: parsed.data.amount,
      });
      if (rpcError) throw new Error(rpcError.message);

      toast({
        variant: "success",
        title: "Investment confirmed",
        description: `${formatCurrency(parsed.data.amount)} is now held in escrow for this opportunity.`,
      });
      setAmount("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not complete this investment.");
      toast({
        variant: "error",
        title: "Investment failed",
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (!userId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Invest in this opportunity</CardTitle>
          <CardDescription>Sign in to fund this farm with your Clover wallet.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button asChild className="w-full">
            <Link href={`/signin?next=${encodeURIComponent(`/listings/${listingId}`)}`}>
              Sign in to invest
              <ArrowRight />
            </Link>
          </Button>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            New to Clover? Create an investor account, fund your wallet, then come back here.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (userId === farmerId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your opportunity</CardTitle>
          <CardDescription>You cannot invest in an opportunity you listed.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="w-full">
            <Link href="/my-listings">Manage my listings</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (status !== "active") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Investments closed</CardTitle>
          <CardDescription>
            This opportunity is currently {status.replace(/_/g, " ")} and is not open for new
            investments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="w-full">
            <Link href="/listings">Browse other opportunities</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invest in this opportunity</CardTitle>
        <CardDescription>
          {formatCurrency(remaining)} remaining · Minimum {formatCurrency(1_000)}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleInvest} className="space-y-4" noValidate>
          <FormField
            label="Investment amount"
            htmlFor="investment-amount"
            required
            error={error ?? undefined}
            hint="Funds are moved securely from your Clover wallet into escrow."
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                ₦
              </span>
              <Input
                id="investment-amount"
                type="number"
                min={1000}
                step="100"
                inputMode="numeric"
                placeholder="100000"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setError(null);
                }}
                aria-invalid={Boolean(error)}
                className="pl-7"
              />
            </div>
          </FormField>

          <div className="flex flex-wrap gap-2">
            {[25, 50, 100].map((share) => {
              const value = Math.floor((remaining * share) / 100 / 1000) * 1000;
              if (value < 1000) return null;
              return (
                <Button
                  key={share}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAmount(String(value));
                    setError(null);
                  }}
                >
                  {share === 100 ? "Fund fully" : `${share}% (${formatCurrency(value, { compact: true })})`}
                </Button>
              );
            })}
          </div>

          {balance !== null ? (
            <div className="flex items-center justify-between rounded-md border bg-secondary/40 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Wallet className="size-3.5" />
                Wallet balance
              </span>
              <span className={balance < Number(amount || 0) ? "font-medium text-destructive" : "font-medium"}>
                {formatCurrency(balance)}
              </span>
            </div>
          ) : null}

          {balance !== null && Number(amount) > balance ? (
            <p className="flex items-start gap-2 text-xs text-destructive">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
              Insufficient balance. Top up your wallet before investing.
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting || remaining < 1000}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {submitting ? "Confirming investment…" : "Confirm investment"}
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            By investing you agree that funds are released only through investor-approved
            disbursements.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
