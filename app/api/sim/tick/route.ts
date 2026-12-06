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

  // A scheduler only calls now and then, so it gets several rounds per call to keep the pace up.
  if (bearer) {
    const results = [];
    for (let round = 0; round < 5; round += 1) {
      results.push(await runTick({ minGapSeconds: 1 }));
      if (round < 4) await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    return NextResponse.json({
      ran: results.some((item) => item.ran),
      events: results.flatMap((item) => item.events),
      errors: results.flatMap((item) => item.errors),
    });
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
