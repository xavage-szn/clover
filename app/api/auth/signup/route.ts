import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signUpSchema } from "@/lib/validations";

/**
 * Test-site signup.
 *
 * The Supabase project requires email confirmation but has no mail provider,
 * so the service-role client creates the auth user as already confirmed. The
 * browser then signs in with the same password to get a normal session.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your details." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient() as unknown as SupabaseClient;

  // Omit `role` from auth metadata so handle_new_user skips its (historically
  // fragile) profile insert. We create the profile and wallet explicitly.
  const { data: created, error } = await admin.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true,
    // A non-null invalid role makes handle_new_user skip its profile insert;
    // we create the profile with the real role below.
    user_metadata: { role: "none", full_name: data.full_name },
  });

  if (error) {
    const message = error.message.toLowerCase().includes("already registered")
      ? "An account with this email already exists. Try signing in."
      : error.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const userId = created.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Could not create your account." }, { status: 500 });
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    role: data.role,
    full_name: data.full_name,
    email: data.email,
    phone: data.phone,
    date_of_birth: data.date_of_birth,
    address: data.address,
    city: data.city,
    state: data.state,
    id_type: data.id_type,
    id_number: data.id_number,
    bank_name: data.bank_name,
    bank_account_number: data.bank_account_number,
    bank_account_name: data.bank_account_name,
    kyc_status: "pending",
    kyc_submitted_at: new Date().toISOString(),
  });
  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 500 });
  }

  // Role-specific columns come from migration 2. If it has not been applied
  // yet, the account still works — these details are simply skipped.
  await admin
    .from("profiles")
    .update({
      farm_name: data.farm_name ?? null,
      farm_size_hectares: data.farm_size_hectares ?? null,
      primary_crop: data.primary_crop ?? null,
      preferred_sector: data.preferred_sector ?? null,
      investment_budget: data.investment_budget ?? null,
    })
    .eq("id", userId);

  const { error: walletError } = await admin.from("wallets").insert({ user_id: userId });
  if (walletError) {
    return NextResponse.json({ error: walletError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, userId });
}
