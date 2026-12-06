import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { runBotReply } from "@/lib/bot-negotiation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Schedules a bot farmer's reply to an offer. The reply arrives after a short random pause, so
 * the conversation feels like a person typing. Only the investor on the offer can ask for it.
 */
export async function POST(request: Request) {
  const supabase = createClient() as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { offerId?: unknown } | null;
  const offerId = typeof body?.offerId === "string" ? body.offerId : "";
  if (!/^[0-9a-f-]{36}$/i.test(offerId)) return NextResponse.json({ error: "Invalid offer." }, { status: 400 });

  // RLS only returns offers the signed-in user takes part in.
  const { data: offer } = await supabase.from("offers").select("id, investor_id").eq("id", offerId).maybeSingle();
  if (!offer || offer.investor_id !== user.id) return NextResponse.json({ error: "Offer not found." }, { status: 404 });

  const delayMs = 3500 + Math.round(Math.random() * 7500);
  setTimeout(() => {
    void runBotReply(offerId);
  }, delayMs);

  return NextResponse.json({ scheduled: true, delayMs });
}
