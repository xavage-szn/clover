import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type RpcResponse = { data: unknown; error: { message: string } | null };
type RpcCapable = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResponse>;
};

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  // Demo setups without a cron secret are left open; production should always set one.
  if (!secret) return true;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

async function finalizeExpired(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data: pending, error: fetchError } = await admin
    .from("disbursement_requests")
    .select("id")
    .eq("status", "pending")
    .lt("voting_ends_at", new Date().toISOString());

  if (fetchError) {
    return NextResponse.json(
      { ok: false, error: `Could not load expired proposals: ${fetchError.message}` },
      { status: 500 }
    );
  }

  let finalized = 0;
  let approved = 0;
  let rejected = 0;
  const failures: { id: string; error: string }[] = [];

  for (const row of pending ?? []) {
    try {
      const { data, error } = await (admin as unknown as RpcCapable).rpc("finalize_disbursement", {
        p_request_id: row.id,
      });
      if (error) {
        failures.push({ id: row.id, error: error.message });
        continue;
      }
      finalized += 1;
      if (data === "approved" || data === "disbursed") approved += 1;
      else if (data === "rejected") rejected += 1;
    } catch (error) {
      failures.push({
        id: row.id,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    scanned: pending?.length ?? 0,
    finalized,
    approved,
    rejected,
    failed: failures.length,
    failures,
  });
}

export async function GET(request: NextRequest) {
  return finalizeExpired(request);
}

export async function POST(request: NextRequest) {
  return finalizeExpired(request);
}
