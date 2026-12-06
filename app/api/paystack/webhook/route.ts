import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { verifyWebhookSignature } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// lib/types.ts omits the Relationships key required by supabase-js 2.110,
// which otherwise narrows typed query results to `never`.
type AdminClient = SupabaseClient;

/** The generated Database type has no RPC signatures, so describe this call locally. */
type RpcCall = (
  fn: string,
  args?: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string } | null }>;

async function creditDeposit(admin: AdminClient, data: any) {
  const reference = typeof data?.reference === "string" ? data.reference : null;
  if (!reference) return;

  const { data: transaction } = await admin
    .from("transactions")
    .select("*")
    .eq("reference", reference)
    .maybeSingle();

  const metadata = (data?.metadata ?? {}) as Record<string, unknown>;
  const userId =
    transaction?.user_id ?? (typeof metadata.user_id === "string" ? metadata.user_id : null);
  const amount = transaction ? Number(transaction.amount) : Math.round(Number(data?.amount)) / 100;
  const paidAmount = Math.round(Number(data?.amount)) / 100;

  if (!userId || !Number.isFinite(paidAmount) || !Number.isFinite(amount) || amount <= 0) return;
  // Never credit an amount that disagrees with the verified Paystack payload.
  if (Math.abs(paidAmount - amount) > 0.01) return;
  // A previous delivery of this event already completed the deposit.
  if (transaction?.status === "completed") return;

  // Call rpc as a method: detaching it from the client loses `this` and the call throws.
  const { error } = await (admin as unknown as { rpc: RpcCall }).rpc("credit_wallet", {
    // The pending deposit row already owns the original reference, while
    // credit_wallet uses transaction references for idempotency.
    p_user_id: userId,
    p_amount: amount,
    p_reference: `CR-${reference}`,
    p_description: "Wallet deposit",
  });
  if (error) throw new Error(error.message);

  if (transaction) {
    await admin
      .from("transactions")
      .update({ status: "completed", paystack_reference: reference })
      .eq("reference", reference);
  }
}

async function handleTransferEvent(admin: AdminClient, eventName: string, data: any) {
  const reference = typeof data?.reference === "string" ? data.reference : null;
  if (!reference) return;

  let { data: requestRow } = await admin
    .from("disbursement_requests")
    .select("*")
    .eq("paystack_reference", reference)
    .maybeSingle();

  if (!requestRow) {
    let linkedTransactionId: string | null = null;

    const byPaystackReference = await admin
      .from("transactions")
      .select("disbursement_request_id")
      .eq("paystack_reference", reference)
      .maybeSingle();

    linkedTransactionId = byPaystackReference.data?.disbursement_request_id ?? null;

    if (!linkedTransactionId) {
      const byReference = await admin
        .from("transactions")
        .select("disbursement_request_id")
        .eq("reference", reference)
        .maybeSingle();
      linkedTransactionId = byReference.data?.disbursement_request_id ?? null;
    }

    if (linkedTransactionId) {
      const found = await admin
        .from("disbursement_requests")
        .select("*")
        .eq("id", linkedTransactionId)
        .maybeSingle();
      requestRow = found.data;
    }
  }
  if (!requestRow) return;

  const succeeded = eventName === "transfer.success";
  if (succeeded && requestRow.status === "disbursed") return;
  if (!succeeded && requestRow.status === "failed") return;

  const failureReason =
    typeof data?.failure_reason === "string"
      ? data.failure_reason
      : typeof data?.description === "string"
        ? data.description
        : null;

  // Guard on the current status so duplicate deliveries are no-ops.
  const { data: updated, error: updateError } = await admin
    .from("disbursement_requests")
    .update({
      status: succeeded ? "disbursed" : "failed",
      paystack_reference: reference,
      failure_reason: succeeded ? null : failureReason,
    })
    .eq("id", requestRow.id)
    .eq("status", requestRow.status)
    .select()
    .maybeSingle();

  if (updateError) throw new Error(updateError.message);
  if (!updated) return;

  if (succeeded) {
    if (requestRow.status === "approved") {
      const { data: wallet } = await admin
        .from("wallets")
        .select("escrow_balance")
        .eq("user_id", requestRow.farmer_id)
        .maybeSingle();
      if (wallet) {
        await admin
          .from("wallets")
          .update({
            escrow_balance: Math.max(0, Number(wallet.escrow_balance) - Number(requestRow.amount)),
          })
          .eq("user_id", requestRow.farmer_id);
      }
    }

    // Let the farmer know the funds reached their account.
    await admin.from("notifications").insert({
      user_id: requestRow.farmer_id,
      title: "Disbursement completed",
      body: `Your approved disbursement of ₦${Number(requestRow.amount).toLocaleString("en-NG")} was sent.`,
      href: "/disbursements",
    });
  }

  const { data: existingTransaction } = await admin
    .from("transactions")
    .select("id")
    .eq("disbursement_request_id", requestRow.id)
    .eq("type", "disbursement")
    .maybeSingle();

  if (existingTransaction) {
    await admin
      .from("transactions")
      .update({ status: succeeded ? "completed" : "failed", paystack_reference: reference })
      .eq("id", existingTransaction.id);
    return;
  }

  const { error: insertError } = await admin.from("transactions").insert({
    user_id: requestRow.farmer_id,
    type: "disbursement",
    amount: Number(requestRow.amount),
    status: succeeded ? "completed" : "failed",
    reference: `DIS-${requestRow.id}`,
    paystack_reference: reference,
    description: succeeded ? "Disbursement to bank account" : "Disbursement failed",
    disbursement_request_id: requestRow.id,
    listing_id: requestRow.listing_id,
    metadata: {
      bank_name: requestRow.bank_name,
      ...(failureReason && !succeeded ? { failure_reason: failureReason } : {}),
    },
  });

  if (insertError) throw new Error(insertError.message);
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    // The signature was valid, so acknowledge rather than cause a retry loop.
    return NextResponse.json({ received: true });
  }

  try {
    if (event?.event === "charge.success") {
      await creditDeposit(createAdminClient() as unknown as AdminClient, event.data);
    } else if (event?.event === "transfer.success" || event?.event === "transfer.failed") {
      await handleTransferEvent(
        createAdminClient() as unknown as AdminClient,
        event.event,
        event.data
      );
    }
  } catch (error) {
    console.error("Paystack webhook processing failed:", error);
  }

  return NextResponse.json({ received: true });
}
