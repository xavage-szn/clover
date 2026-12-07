"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

/** Approve a company onto the market, or reject it and refund its capital deposit. */
export function CompanyReview({ companyId, ticker }: { companyId: string; ticker: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState<"approve" | "reject" | null>(null);

  async function review(approve: boolean) {
    setBusy(approve ? "approve" : "reject");
    try {
      const { error } = await (createClient() as unknown as Rpc).rpc("admin_review_company", {
        p_company_id: companyId,
        p_approve: approve,
        p_note: note.trim() || null,
      });
      if (error) throw new Error(error.message);
      toast({
        variant: "success",
        title: approve ? `${ticker} approved` : `${ticker} rejected`,
        description: approve ? "The company is now listed on the market." : "The capital deposit was refunded to the owner.",
      });
      router.refresh();
    } catch (error) {
      toast({ variant: "error", title: "That did not work", description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note to the owner (optional)" aria-label="Note to the owner" maxLength={200} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy !== null} onClick={() => void review(true)}>
          {busy === "approve" ? <Loader2 className="animate-spin" /> : <Check />}
          Approve
        </Button>
        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busy !== null} onClick={() => void review(false)}>
          {busy === "reject" ? <Loader2 className="animate-spin" /> : <X />}
          Reject and refund
        </Button>
      </div>
    </div>
  );
}
