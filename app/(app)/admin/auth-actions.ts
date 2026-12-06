"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AdminSignInResult = { ok: boolean; message: string };

const DENIED = "This account is not authorized to use the admin console.";

/**
 * Administrator sign-in. The root admin is set up in Supabase, and only accounts with the admin
 * role get past this point. The check happens before any session is created, so a failed attempt
 * never touches a visitor's existing session on the site.
 */
export async function adminSignInAction(email: string, password: string): Promise<AdminSignInResult> {
  try {
    const address = email.trim().toLowerCase();
    if (!address || !password) return { ok: false, message: "Enter your email and password." };

    const probe = createStatelessClient(getEnv("NEXT_PUBLIC_SUPABASE_URL"), getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await probe.auth.signInWithPassword({ email: address, password });
    if (error || !data.user) return { ok: false, message: "Those sign-in details are not right." };

    const admin = createAdminClient() as unknown as SupabaseClient;
    const { data: profile } = await admin.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    const role = (profile as { role?: string } | null)?.role;
    if (role !== "admin") {
      // The password was right, so it is safe to say why. This is the usual "SQL matched no row" case.
      const why = profile ? `Its role is "${role}", not "admin".` : "It has no profile row yet.";
      return { ok: false, message: `${DENIED} ${why} Run the root-admin SQL for this exact account.` };
    }

    // Verified as an admin. Now create the real session in this browser's cookies.
    const session = createClient();
    const { error: sessionError } = await session.auth.signInWithPassword({ email: address, password });
    if (sessionError) return { ok: false, message: "Those sign-in details are not right." };

    // No revalidation here: the browser refreshes the page itself once this returns.
    return { ok: true, message: "Signed in." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Please try again." };
  }
}
