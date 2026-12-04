import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getSiteUrl } from "@/lib/env";
import { initializePayment } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { generateReference } from "@/lib/utils";
import { depositSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // lib/types.ts omits the Relationships key required by supabase-js 2.110,
  // which otherwise narrows typed query results to `never`.
  const supabase = createClient() as unknown as SupabaseClient;
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Please sign in to fund your wallet." }, { status: 401 });
  }
  if (!user.email) {
    return NextResponse.json(
      { error: "Your account needs an email address before you can fund your wallet." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = depositSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid amount." },
      { status: 400 }
    );
  }

  const { amount } = parsed.data;
  const admin = createAdminClient() as unknown as SupabaseClient;
  const reference = generateReference("DEP");

  const { error: insertError } = await admin.from("transactions").insert({
    user_id: user.id,
    type: "deposit",
    amount,
    status: "pending",
    reference,
    description: "Wallet deposit",
  });

  if (insertError) {
    return NextResponse.json(
      { error: "We could not start your deposit. Please try again." },
      { status: 500 }
    );
  }

  try {
    const { authorization_url } = await initializePayment({
      email: user.email,
      amount,
      reference,
      callbackUrl: `${getSiteUrl()}/api/paystack/callback?reference=${reference}`,
      metadata: { user_id: user.id },
    });

    return NextResponse.json({ authorization_url });
  } catch (error) {
    // The payment never started — clear the placeholder transaction.
    await admin.from("transactions").delete().eq("reference", reference).eq("status", "pending");

    const message =
      error instanceof Error && error.message
        ? error.message
        : "Paystack could not start this payment. Please try again.";

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
