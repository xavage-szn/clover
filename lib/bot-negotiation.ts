import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { decide, isBotEmail, moodFromId } from "@/lib/bots";
import { getEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Login for a bot farmer. Derived from a server secret, so only the server can ever use it. */
export function botPassword(email: string) {
  return createHmac("sha256", getEnv("SUPABASE_SERVICE_ROLE_KEY"))
    .update(`bot-password:${email.toLowerCase()}`)
    .digest("base64url");
}

const inFlight = new Set<string>();

export type BotReplyResult = { replied: boolean; reason?: string };

/**
 * Lets a bot farmer answer an investor's latest message on an offer. The bot signs in as the
 * farmer and uses the same respond_offer function a human farmer would, so escrow and
 * investments move exactly as they do for a real farmer.
 */
export async function runBotReply(offerId: string): Promise<BotReplyResult> {
  if (inFlight.has(offerId)) return { replied: false, reason: "already replying" };
  inFlight.add(offerId);
  try {
    const admin = createAdminClient() as unknown as SupabaseClient;

    const { data: offer } = await admin.from("offers").select("*").eq("id", offerId).maybeSingle();
    if (!offer) return { replied: false, reason: "offer not found" };
    if (offer.status !== "pending" && offer.status !== "countered") return { replied: false, reason: "negotiation closed" };

    const { data: messages } = await admin
      .from("offer_messages")
      .select("sender_id, body, created_at")
      .eq("offer_id", offerId)
      .order("created_at", { ascending: true });
    const thread = (messages ?? []) as { sender_id: string; body: string; created_at: string }[];
    const last = thread[thread.length - 1];
    if (!last || last.sender_id !== offer.investor_id) return { replied: false, reason: "nothing to answer" };

    const [{ data: farmer }, { data: investor }, { data: listing }] = await Promise.all([
      admin.from("profiles").select("email, full_name").eq("id", offer.farmer_id).maybeSingle(),
      admin.from("profiles").select("full_name").eq("id", offer.investor_id).maybeSingle(),
      admin.from("listings").select("*").eq("id", offer.listing_id).maybeSingle(),
    ]);
    if (!farmer || !isBotEmail(farmer.email)) return { replied: false, reason: "not a bot farmer" };
    if (!listing) return { replied: false, reason: "listing not found" };

    const decision = decide({
      listing: {
        title: listing.title,
        funding_model: listing.funding_model,
        amount_requested: Number(listing.amount_requested),
        amount_raised: Number(listing.amount_raised),
        equity_offered: listing.equity_offered === null ? null : Number(listing.equity_offered),
        fixed_gain_rate: listing.fixed_gain_rate === null ? null : Number(listing.fixed_gain_rate),
        duration_months: Number(listing.duration_months),
      },
      offer: {
        amount: Number(offer.amount),
        equity_offered: offer.equity_offered === null ? null : Number(offer.equity_offered),
        fixed_gain_rate: offer.fixed_gain_rate === null ? null : Number(offer.fixed_gain_rate),
        duration_months: Number(offer.duration_months),
      },
      investorName: investor?.full_name ?? "there",
      investorMessage: last.body,
      round: thread.filter((message) => message.sender_id === offer.farmer_id).length,
      mood: moodFromId(offer.listing_id),
    });

    const botClient = createSupabaseClient(getEnv("NEXT_PUBLIC_SUPABASE_URL"), getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signIn = await botClient.auth.signInWithPassword({ email: farmer.email, password: botPassword(farmer.email) });
    if (signIn.error) return { replied: false, reason: `bot sign-in failed: ${signIn.error.message}` };

    const { error } = await (botClient as unknown as SupabaseClient).rpc("respond_offer", {
      p_offer_id: offerId,
      p_action: decision.action,
      p_amount: decision.action === "counter" ? Number(offer.amount) : null,
      p_equity_offered: decision.action === "counter" ? decision.equity : null,
      p_fixed_gain_rate: decision.action === "counter" ? decision.fixedGain : null,
      p_duration_months: decision.action === "counter" ? decision.duration : null,
      p_message: decision.message,
    });
    await botClient.auth.signOut().catch(() => undefined);

    if (error) return { replied: false, reason: error.message };
    return { replied: true };
  } catch (error) {
    return { replied: false, reason: error instanceof Error ? error.message : "unexpected error" };
  } finally {
    inFlight.delete(offerId);
  }
}
