import { NextResponse } from "next/server";

import { getCardDetails } from "@/lib/card";
import { getProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Full card details are only sent on request, to the signed-in owner. */
export async function GET() {
  const profile = await getProfile().catch(() => null);
  if (!profile) {
    return NextResponse.json({ error: "Please sign in to view your card." }, { status: 401 });
  }
  const details = getCardDetails(profile.id, profile.created_at);
  return NextResponse.json(details, { headers: { "Cache-Control": "no-store" } });
}
