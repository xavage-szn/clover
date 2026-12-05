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
  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true,
    user_metadata: {
      role: data.role,
      full_name: data.full_name,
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
      farm_name: data.farm_name,
      farm_size_hectares: data.farm_size_hectares,
      primary_crop: data.primary_crop,
      preferred_sector: data.preferred_sector,
      investment_budget: data.investment_budget,
    },
  });

  if (error) {
    const message = error.message.toLowerCase().includes("already registered")
      ? "An account with this email already exists. Try signing in."
      : error.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, userId: created.user?.id });
}
