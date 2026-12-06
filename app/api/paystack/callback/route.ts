import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getSiteUrl } from "@/lib/env";
import { verifyPayment } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** The generated Database type has no RPC signatures, so describe this call locally. */
type RpcCall = (
  fn: string,
  args?: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string } | null }>;

export async function GET(request: Request) {
  const siteUrl = getSiteUrl();
  const reference = new URL(request.url).searchParams.get("reference");

  if (!reference) {
    return NextResponse.redirect(`${siteUrl}/portfolio?deposit=failed`);
  }

  try {
    const payment = await verifyPayment(reference);
    // lib/types.ts omits the Relationships key required by supabase-js 2.110,
    // which otherwise narrows typed query results to `never`.
    const admin = createAdminClient() as unknown as SupabaseClient;
    const { data: transaction } = await admin
      .from("transactions")
      .select("*")
      .eq("reference", reference)
      .maybeSingle();

    const paidAmount = Math.round(Number(payment?.amount)) / 100;
    const expectedAmount = Number(transaction?.amount);

    if (
      payment?.status !== "success" ||
      !transaction ||
      !Number.isFinite(paidAmount) ||
      !Number.isFinite(expectedAmount) ||
      Math.abs(paidAmount - expectedAmount) > 0.01
    ) {
      throw new Error("Payment could not be verified for this deposit.");
    }

    if (transaction.status !== "completed") {
      const rpc = admin.rpc as unknown as RpcCall;
      const { error } = await rpc("credit_wallet", {
        // credit_wallet is idempotent on transaction reference. The pending
        // deposit row already owns the original reference, so the credit uses
        // a stable, distinct one.
        p_user_id: transaction.user_id,
        p_amount: expectedAmount,
        p_reference: `CR-${reference}`,
        p_description: transaction.description ?? "Wallet deposit",
      });

      if (error) throw new Error(error.message);
    }

    const { error: updateError } = await admin
      .from("transactions")
      .update({
        status: "completed",
        paystack_reference: payment.reference ?? reference,
      })
      .eq("reference", reference);

    if (updateError) throw new Error(updateError.message);

    return NextResponse.redirect(`${siteUrl}/portfolio?deposit=success`);
  } catch (error) {
    console.error("Paystack callback failed:", error);
    return NextResponse.redirect(`${siteUrl}/portfolio?deposit=failed`);
  }
}
