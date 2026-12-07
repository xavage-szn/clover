"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SendResult = { ok: boolean; message: string };

/** Sends money from the admin's wallet to a user, found by email. The database enforces the rules. */
export async function sendFunds(input: { email: string; amount: number; note: string }): Promise<SendResult> {
  const admin = await requireAdminPage();
  const email = input.email.trim().toLowerCase();
  const amount = Number(input.amount);
  if (!email) return { ok: false, message: "Enter the email of the person you are sending to." };
  if (!Number.isFinite(amount) || amount < 100) return { ok: false, message: "The smallest transfer is ₦100." };

  const lookup = createAdminClient() as unknown as SupabaseClient;
  const { data: person } = await lookup.from("profiles").select("id, full_name, role").ilike("email", email).maybeSingle();
  const target = person as { id: string; full_name: string; role: string } | null;
  if (!target) return { ok: false, message: "No account has that email." };
  if (target.id === admin.id) return { ok: false, message: "Choose someone other than yourself." };

  // The transfer runs as the signed-in admin, so the database checks who is asking.
  const supabase = createClient() as unknown as SupabaseClient;
  const { error } = await supabase.rpc("admin_send_funds", { p_to: target.id, p_amount: amount, p_note: input.note.trim() || null });
  if (error) return { ok: false, message: error.message };

  revalidatePath("/admin/send-funds");
  revalidatePath("/admin/profile");
  return { ok: true, message: `Sent ₦${amount.toLocaleString("en-NG")} to ${target.full_name}.` };
}
