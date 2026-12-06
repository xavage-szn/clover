"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { floodMarket } from "@/lib/simulation/engine";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PlatformActionResult = { ok: boolean; message: string };

function plain(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

/** Re-checks the caller on every action. The layout check is only for display. */
async function requireAdmin() {
  const supabase = createClient() as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Your session has expired. Sign in again and retry.");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if ((profile as { role?: string } | null)?.role !== "admin") throw new Error("You don't have permission to do that.");
  return { adminId: user.id, supabase };
}

async function audit(adminId: string, action: string, targetType: string, targetId: string, details: Record<string, unknown>) {
  const admin = createAdminClient() as unknown as SupabaseClient;
  await admin.from("admin_audit_log").insert({
    admin_id: adminId,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
  });
}

export async function suspendUserAction(userId: string, suspend: boolean, reason: string): Promise<PlatformActionResult> {
  try {
    const { adminId, supabase } = await requireAdmin();
    if (suspend && reason.trim().length < 5) {
      return { ok: false, message: "Give a short reason so the user knows why." };
    }
    if (userId === adminId) return { ok: false, message: "You cannot suspend your own account." };

    // Runs as the signed-in admin so the database can check the role and refuse admin targets.
    const { error } = await supabase.rpc("admin_set_suspended", {
      p_user_id: userId,
      p_suspended: suspend,
      p_reason: reason.trim() || null,
    });
    if (error) return { ok: false, message: error.message };

    // Also stop (or allow) new sign-ins.
    const admin = createAdminClient() as unknown as SupabaseClient;
    await admin.auth.admin.updateUserById(userId, { ban_duration: suspend ? "876000h" : "none" });

    await audit(adminId, suspend ? "user_suspended" : "user_reinstated", "profile", userId, { reason: reason.trim() || null });
    revalidatePath("/admin/users");
    return { ok: true, message: suspend ? "Account suspended and signed out of new sessions." : "Account reinstated." };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}

export async function createUserAction(input: {
  email: string;
  password: string;
  full_name: string;
  role: "farmer" | "investor" | "admin";
}): Promise<PlatformActionResult> {
  try {
    const { adminId } = await requireAdmin();
    const email = input.email.trim().toLowerCase();
    const fullName = input.full_name.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Enter a valid email address." };
    if (fullName.length < 3) return { ok: false, message: "Enter the person's full name." };
    if (input.password.length < 8) return { ok: false, message: "The password needs at least 8 characters." };
    if (!["farmer", "investor", "admin"].includes(input.role)) return { ok: false, message: "Choose a role." };

    const admin = createAdminClient() as unknown as SupabaseClient;
    // A non-null invalid role makes the signup trigger skip its insert; the profile is created below.
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: { role: "none", full_name: fullName },
    });
    if (error || !created.user) {
      const text = error?.message ?? "Could not create the account.";
      return { ok: false, message: text.toLowerCase().includes("already") ? "An account with this email already exists." : text };
    }

    const userId = created.user.id;
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      role: input.role,
      full_name: fullName,
      email,
      kyc_status: input.role === "admin" ? "verified" : "not_started",
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(userId);
      return { ok: false, message: profileError.message };
    }
    await admin.from("wallets").insert({ user_id: userId });

    await audit(adminId, "user_created", "profile", userId, { role: input.role, email });
    revalidatePath("/admin/users");
    return { ok: true, message: `${fullName} was added as ${input.role === "admin" ? "an admin" : `a ${input.role}`}.` };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}

export async function updateSettingsAction(input: {
  min_runtime_minutes: number;
  max_runtime_minutes: number;
  min_funding_minutes: number;
  max_funding_minutes: number;
  max_investor_share_pct: number;
}): Promise<PlatformActionResult> {
  try {
    const { adminId } = await requireAdmin();
    const values = {
      min_runtime_minutes: Math.round(Number(input.min_runtime_minutes)),
      max_runtime_minutes: Math.round(Number(input.max_runtime_minutes)),
      min_funding_minutes: Math.round(Number(input.min_funding_minutes)),
      max_funding_minutes: Math.round(Number(input.max_funding_minutes)),
      max_investor_share_pct: Number(input.max_investor_share_pct),
    };
    if (Object.values(values).some((value) => !Number.isFinite(value) || value < 1)) {
      return { ok: false, message: "Every limit must be at least 1 minute." };
    }
    if (values.max_runtime_minutes < values.min_runtime_minutes) {
      return { ok: false, message: "The maximum project duration must be at least the minimum." };
    }
    if (values.max_funding_minutes < values.min_funding_minutes) {
      return { ok: false, message: "The maximum raise window must be at least the minimum." };
    }
    if (values.max_investor_share_pct < 1 || values.max_investor_share_pct > 100) {
      return { ok: false, message: "The investor limit must be between 1 and 100 percent." };
    }
    if (values.max_runtime_minutes > 10_080) return { ok: false, message: "A project cannot run longer than 7 days (10080 minutes)." };

    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin
      .from("platform_settings")
      .update({ ...values, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) return { ok: false, message: error.message };

    await audit(adminId, "settings_updated", "settings", "1", values);
    revalidatePath("/admin/simulation");
    revalidatePath("/listings/new");
    return { ok: true, message: "Project limits saved. New projects follow them straight away." };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}

export async function floodBotsAction(input: {
  investors: number;
  farmers: number;
  listings: number;
}): Promise<PlatformActionResult> {
  try {
    const { adminId } = await requireAdmin();
    const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
    const request = {
      investors: clamp(input.investors, 40),
      farmers: clamp(input.farmers, 40),
      listings: clamp(input.listings, 30),
    };
    if (request.investors + request.farmers + request.listings === 0) {
      return { ok: false, message: "Choose at least one bot or opportunity to add." };
    }
    const result = await floodMarket(request);
    await audit(adminId, "bots_flooded", "simulation", "1", { ...request, ...result });
    revalidatePath("/admin/simulation");
    revalidatePath("/admin");
    const base = `Added ${result.farmers} farmers, ${result.investors} investors and ${result.listings} opportunities. Bots made ${result.investments} investments.`;
    return { ok: true, message: result.errors.length ? `${base} Some steps failed: ${result.errors[0]}` : base };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}

export async function closeListingAction(listingId: string, reason: string): Promise<PlatformActionResult> {
  try {
    const { adminId, supabase } = await requireAdmin();
    const { data, error } = await supabase.rpc("admin_close_listing", { p_listing_id: listingId, p_reason: reason.trim() || null });
    if (error) return { ok: false, message: error.message };
    await audit(adminId, "listing_closed", "listing", listingId, { reason: reason.trim() || null, result: data });
    revalidatePath("/admin/listings");
    return {
      ok: true,
      message: data === "closed" ? "Project closed and investors refunded." : "Project ended early and settled.",
    };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}

export async function removeReviewAction(reviewId: string): Promise<PlatformActionResult> {
  try {
    const { adminId } = await requireAdmin();
    const admin = createAdminClient() as unknown as SupabaseClient;
    const { error } = await admin.from("reviews").delete().eq("id", reviewId);
    if (error) return { ok: false, message: error.message };
    await audit(adminId, "review_removed", "review", reviewId, {});
    revalidatePath("/admin/reviews");
    return { ok: true, message: "Review removed." };
  } catch (error) {
    return { ok: false, message: plain(error) };
  }
}
