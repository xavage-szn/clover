import type { SupabaseClient } from "@supabase/supabase-js";

import { verifyPayment } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";

/** The generated Database type has no RPC signatures, so describe this call locally. */
type RpcCall = (
  fn: string,
  args?: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string } | null }>;

export type SettleResult = { ok: true } | { ok: false; reason: string; final?: boolean };

/**
 * Confirms a Paystack payment and credits the wallet. Safe to call any number of times for the
 * same reference: the credit is idempotent, and a completed deposit is left alone. Used by the
 * Paystack return page, the webhook and the portfolio page (which retries pending deposits).
 */
export async function settleDeposit(reference: string): Promise<SettleResult> {
  try {
    // lib/types.ts omits the Relationships key required by supabase-js 2.110,
    // which otherwise narrows typed query results to `never`.
    const admin = createAdminClient() as unknown as SupabaseClient;

    const { data: transaction, error: lookupError } = await admin
      .from("transactions")
      .select("*")
      .eq("reference", reference)
      .eq("type", "deposit")
      .maybeSingle();

    if (lookupError) return { ok: false, reason: `Could not read the deposit record: ${lookupError.message}` };
    if (!transaction) return { ok: false, reason: "No deposit was found for this payment reference.", final: true };
    if (transaction.status === "completed") return { ok: true };

    const payment = await verifyPayment(reference);

    if (payment?.status === "failed" || payment?.status === "reversed") {
      await admin.from("transactions").update({ status: "failed" }).eq("reference", reference);
      return { ok: false, reason: "Paystack reported this payment as failed.", final: true };
    }
    if (payment?.status !== "success") {
      return { ok: false, reason: "Paystack has not confirmed this payment yet." };
    }

    const paidAmount = Math.round(Number(payment.amount)) / 100;
    const expectedAmount = Number(transaction.amount);
    if (!Number.isFinite(paidAmount) || !Number.isFinite(expectedAmount) || Math.abs(paidAmount - expectedAmount) > 0.01) {
      return { ok: false, reason: "The amount paid does not match the deposit amount.", final: true };
    }

    // Every account should already have a wallet; create one if the signup step missed it.
    const { data: wallet } = await admin
      .from("wallets")
      .select("id")
      .eq("user_id", transaction.user_id)
      .maybeSingle();
    if (!wallet) {
      const { error: walletError } = await admin
        .from("wallets")
        .upsert({ user_id: transaction.user_id }, { onConflict: "user_id", ignoreDuplicates: true });
      if (walletError) return { ok: false, reason: `Could not create the wallet: ${walletError.message}` };
    }

    // Call rpc as a method: detaching it from the client loses `this` and the call throws.
    const { error: creditError } = await (admin as unknown as { rpc: RpcCall }).rpc("credit_wallet", {
      // The pending deposit row owns the original reference, so the credit uses a stable,
      // distinct one. credit_wallet returns early if it has already been applied.
      p_user_id: transaction.user_id,
      p_amount: expectedAmount,
      p_reference: `CR-${reference}`,
      p_description: transaction.description ?? "Wallet deposit",
    });
    if (creditError) return { ok: false, reason: `Could not credit the wallet: ${creditError.message}` };

    const { error: updateError } = await admin
      .from("transactions")
      .update({ status: "completed", paystack_reference: payment.reference ?? reference })
      .eq("reference", reference);
    if (updateError) return { ok: false, reason: `Credited, but could not mark the deposit complete: ${updateError.message}` };

    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Unexpected error while confirming the deposit." };
  }
}
