"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getBankCodeByName, initiateTransfer } from "@/lib/paystack";
import { generateReference } from "@/lib/utils";
import {
  adminListingDecisionSchema,
  disputeResolutionSchema,
} from "@/lib/validations";

export type ActionResult = { ok: boolean; message: string };

type RpcResponse = { data: unknown; error: { message: string } | null };
type RpcCapable = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResponse>;
};

async function callRpc<T>(
  client: unknown,
  fn: string,
  args: Record<string, unknown>
): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await (client as RpcCapable).rpc(fn, args);
  return { data: (data ?? null) as T | null, error: error?.message ?? null };
}

function plainError(error: unknown) {
  if (error instanceof Error) {
    const message = error.message;
    if (message.includes("session") || message.includes("sign in"))
      return "Your session has expired. Sign in again and retry.";
    if (message.includes("permission"))
      return "You don't have permission to do that.";
    return message;
  }
  return "Something went wrong. Please try again.";
}

/** Re-check the caller's identity on every mutation — the layout check is only for display. */
async function verifiedAdminId() {
  const supabase = createClient() as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Your session has expired. Sign in again and retry.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "admin") throw new Error("You don't have permission to do that.");
  return user.id;
}

async function writeAudit(
  admin: SupabaseClient,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>
) {
  await admin.from("admin_audit_log").insert({
    admin_id: adminId,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
  });
}

export async function kycDecisionAction(
  userId: string,
  decision: "verified" | "rejected",
  reason: string
): Promise<ActionResult> {
  try {
    const adminId = await verifiedAdminId();
    const note = reason.trim();
    if (decision === "rejected" && note.length < 5) {
      return { ok: false, message: "Give a short reason so the user knows what to fix." };
    }

    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin
      .from("profiles")
      .update({
        kyc_status: decision,
        kyc_reviewed_at: new Date().toISOString(),
        kyc_rejection_reason: decision === "rejected" ? note : null,
      })
      .eq("id", userId);
    if (error) return { ok: false, message: plainError(error) };

    await admin.from("notifications").insert({
      user_id: userId,
      title: decision === "verified" ? "KYC approved" : "KYC needs attention",
      body:
        decision === "verified"
          ? "Your identity check is complete. You can now use all Clover features."
          : `Your identity check was not approved: ${note}`,
      href: "/onboarding",
    });
    await writeAudit(admin, adminId, `kyc_${decision}`, "profile", userId, {
      decision,
      reason: note || null,
    });

    revalidatePath("/admin/users");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message:
        decision === "verified"
          ? "KYC approved. The user can now use all features."
          : "KYC rejected. The user was told what to correct.",
    };
  } catch (error) {
    return { ok: false, message: plainError(error) };
  }
}

export async function listingDecisionAction(
  listingId: string,
  decision: "active" | "rejected",
  reason: string
): Promise<ActionResult> {
  try {
    const adminId = await verifiedAdminId();
    const parsed = adminListingDecisionSchema.safeParse({
      status: decision,
      rejection_reason: reason.trim() || null,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check the details you entered and try again.",
      };
    }
    if (decision === "rejected" && !parsed.data.rejection_reason) {
      return { ok: false, message: "Give a reason so the farmer knows what to change." };
    }

    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin
      .from("listings")
      .update({
        status: parsed.data.status,
        rejection_reason: parsed.data.status === "rejected" ? parsed.data.rejection_reason : null,
      })
      .eq("id", listingId);
    if (error) return { ok: false, message: plainError(error) };

    await writeAudit(admin, adminId, `listing_${decision}`, "listing", listingId, {
      status: parsed.data.status,
      reason: parsed.data.rejection_reason,
    });

    revalidatePath("/admin/listings");
    revalidatePath("/listings");
    return {
      ok: true,
      message:
        decision === "active"
          ? "Opportunity published and open for investment."
          : "Opportunity rejected. The farmer was given your reason.",
    };
  } catch (error) {
    return { ok: false, message: plainError(error) };
  }
}

export async function disputeResolutionAction(
  disputeId: string,
  input: { status: "resolved" | "closed"; resolution: string }
): Promise<ActionResult> {
  try {
    const adminId = await verifiedAdminId();
    const parsed = disputeResolutionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Describe the resolution before saving.",
      };
    }

    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin
      .from("disputes")
      .update({
        status: parsed.data.status,
        resolution: parsed.data.resolution,
        resolved_by: adminId,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", disputeId);
    if (error) return { ok: false, message: plainError(error) };

    await writeAudit(admin, adminId, `dispute_${parsed.data.status}`, "dispute", disputeId, {
      status: parsed.data.status,
      resolution: parsed.data.resolution,
    });

    revalidatePath("/admin/disputes");
    revalidatePath("/disputes");
    revalidatePath(`/disputes/${disputeId}`);
    return {
      ok: true,
      message:
        parsed.data.status === "resolved"
          ? "Dispute marked as resolved with your explanation saved."
          : "Dispute closed. Your note was saved for the record.",
    };
  } catch (error) {
    return { ok: false, message: plainError(error) };
  }
}

export async function runPayoutAction(requestId: string): Promise<ActionResult> {
  try {
    const adminId = await verifiedAdminId();
    const admin = createAdminClient() as unknown as SupabaseClient;

    const { data: request, error: fetchError } = await admin
      .from("disbursement_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle();
    if (fetchError) return { ok: false, message: plainError(fetchError) };
    if (!request) return { ok: false, message: "That funding proposal could not be found." };
    if (request.status !== "approved") {
      return {
        ok: false,
        message:
          "Only approved proposals can be paid out. Finalise the investor vote first.",
      };
    }

    let bankCode: string;
    try {
      bankCode = await getBankCodeByName(request.bank_name);
    } catch {
      return {
        ok: false,
        message: `We couldn't match "${request.bank_name}" to a Paystack bank. Ask the farmer to confirm the bank name, then try again.`,
      };
    }

    const reference = generateReference("PAY");
    let transfer: { reference: string; status: string };
    try {
      transfer = await initiateTransfer({
        accountNumber: request.bank_account_number,
        bankCode,
        recipientName: request.bank_account_name,
        amount: Number(request.amount),
        reference,
      });
    } catch (error) {
      return {
        ok: false,
        message: `The transfer could not be started: ${plainError(error)}`,
      };
    }

    const state = (transfer.status ?? "").toLowerCase();
    const wentThrough = ["success", "pending", "processing"].includes(state);

    if (!wentThrough) {
      const { error: updateError } = await admin
        .from("disbursement_requests")
        .update({
          status: "failed",
          failure_reason: `Paystack returned "${transfer.status || "unknown"}". No money was sent.`,
        })
        .eq("id", requestId);
      await writeAudit(admin, adminId, "payout_failed", "disbursement_request", requestId, {
        reference,
        transfer_status: transfer.status ?? null,
        update_error: updateError?.message ?? null,
      });
      revalidatePath("/admin");
      revalidatePath(`/disbursements/${requestId}`);
      return {
        ok: false,
        message: `Paystack did not complete the transfer (${transfer.status || "unknown"}). Nothing was debited. Try again after checking the account details.`,
      };
    }

    const { error: rpcError } = await callRpc<void>(admin, "mark_disbursed", {
      p_request_id: requestId,
      p_paystack_reference: transfer.reference,
    });
    if (rpcError) {
      return {
        ok: false,
        message: `The transfer started but Clover couldn't record it: ${rpcError}. Contact support with reference ${transfer.reference}.`,
      };
    }

    await writeAudit(admin, adminId, "payout_completed", "disbursement_request", requestId, {
      reference: transfer.reference,
      transfer_status: transfer.status,
      amount: Number(request.amount),
    });
    revalidatePath("/admin");
    revalidatePath("/admin/investments");
    revalidatePath(`/disbursements/${requestId}`);
    return {
      ok: true,
      message: `Transfer sent to ${request.bank_account_name}. Paystack reference: ${transfer.reference}.`,
    };
  } catch (error) {
    return { ok: false, message: plainError(error) };
  }
}

/** Pause, resume or change how busy the market simulation is. Admin only. */
export async function setSimulationAction(
  enabled: boolean,
  intensity: "low" | "normal" | "high"
): Promise<ActionResult> {
  try {
    const adminId = await verifiedAdminId();
    if (!["low", "normal", "high"].includes(intensity)) {
      return { ok: false, message: "Choose low, normal or high." };
    }
    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin.from("sim_state").update({ enabled, intensity }).eq("id", 1);
    if (error) return { ok: false, message: error.message };
    await writeAudit(admin, adminId, enabled ? "simulation_resumed" : "simulation_paused", "simulation", "1", {
      intensity,
    });
    revalidatePath("/admin");
    return { ok: true, message: enabled ? `Simulation running (${intensity}).` : "Simulation paused." };
  } catch (error) {
    return { ok: false, message: plainError(error) };
  }
}
