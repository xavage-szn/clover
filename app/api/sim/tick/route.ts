import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { runTick } from "@/lib/simulation/engine";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Runs one simulation tick. Any signed-in user's open tab can trigger it, and a scheduler can
 * call it with the cron secret. The database allows only one tick per few seconds, so many
 * tabs together never run the market faster than one.
 */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const bearer = secret && request.headers.get("authorization") === `Bearer ${secret}`;

  if (!bearer) {
    const supabase = createClient() as unknown as SupabaseClient;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  }

  const result = await runTick({ minGapSeconds: 3 });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

export async function GET(request: NextRequest) {
  return handle(request);
}
