"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

/** The borrower repays one loan, principal and interest, straight from their wallet. */
export function RepayButton({ loanId, amount }: { loanId: string; amount: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  async function repay() {
    setBusy(true);
    try {
      const { error } = await (createClient() as unknown as Rpc).rpc("repay_loan", { p_loan_id: loanId });
      if (error) throw new Error(error.message);
      toast({ variant: "success", title: "Loan repaid", description: `${formatCurrency(amount)} was sent to the lender.` });
      router.refresh();
    } catch (error) {
      toast({
        variant: "error",
        title: "Could not repay",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" onClick={repay} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Landmark />}
      Repay {formatCurrency(amount)}
    </Button>
  );
}
