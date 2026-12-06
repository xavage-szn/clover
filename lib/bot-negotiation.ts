import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { decide, isBotEmail, moodFromId, readMessage } from "@/lib/bots";
import { getEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Login for a bot farmer. Derived from a server secret, so only the server can ever use it. */
export function botPassword(email: string) {
  return createHmac("sha256", getEnv("SUPABASE_SERVICE_ROLE_KEY"))
    .update(`bot-password:${email.toLowerCase()}`)
    .digest("base64url");
}

const inFlight = new Set<string>();

/** A short, friendly answer to a plain chat message. It never changes the terms. */
function chatReply(message: string, investorName: string, title: string) {
  const signals = readMessage(message);
  const first = investorName.split(" ")[0] || "there";
  const lines: string[] = [];
  if (signals.rude) return `I would like to keep this respectful, ${first}. Happy to keep talking about "${title}" when you are.`;
  lines.push(signals.greeting ? `Hello ${first}, good to hear from you.` : `Thanks ${first}.`);
  if (signals.thanks) lines.push("You are very welcome.");
  if (signals.question)
    lines.push(`Happy to explain. "${title}" is run day to day by me, and every naira you put in is only released after investors vote on how it is used.`);
  if (signals.haggle) lines.push("If you would like different terms, use Adjust terms and I will look at it properly.");
  if (signals.urgent) lines.push("I will keep an eye on this conversation so we can move quickly.");
  if (lines.length < 2) lines.push("If the terms look right to you, accepting them is the quickest way forward. I am here if you need anything else.");
  return lines.join(" ");
}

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

    // The farmer's own terms are still the latest proposal, so this is just chat. Reply in words.
    if (offer.updated_by !== offer.investor_id) {
      const reply = chatReply(last.body, investor?.full_name ?? "there", listing.title);
      await admin
        .from("offer_messages")
        .insert({ offer_id: offerId, sender_id: offer.farmer_id, body: reply, offer_snapshot: {} });
      await admin.from("offers").update({ latest_message: reply }).eq("id", offerId);
      await admin.from("notifications").insert({
        user_id: offer.investor_id,
        title: "New message",
        body: reply.slice(0, 120),
        href: `/messages/${offerId}`,
      });
      return { replied: true };
    }

    // Equity is negotiated as "how much stake for this amount". Compare like with like: the fair stake for
    // the offered amount is the proportional share of the stake on sale.
    const isEquity = listing.funding_model === "equity";
    const askStake = Number(listing.equity_offered ?? 0);
    const askMoney = Number(listing.amount_requested);
    const stakeLeft = Math.max(0, askStake - Number(listing.stake_sold ?? 0));
    const fairStake = (amount: number) => (askMoney > 0 ? Math.round((amount / askMoney) * askStake * 1000) / 1000 : 0);

    let decision = decide({
      listing: {
        title: listing.title,
        funding_model: listing.funding_model,
        amount_requested: Number(listing.amount_requested),
        amount_raised: Number(listing.amount_raised),
        equity_offered: isEquity ? fairStake(Number(offer.amount)) : listing.equity_offered === null ? null : Number(listing.equity_offered),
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

    if (isEquity && stakeLeft < 0.1) {
      decision = { action: "reject", message: "All of the stake on offer has already been sold. Thank you for your interest." };
    } else if (isEquity) {
      const offeredStake = offer.equity_offered === null ? fairStake(Number(offer.amount)) : Number(offer.equity_offered);
      if (decision.action === "counter") {
        // A counter's stake was worked out for the offered amount. Scale it if the amount changed, and never past what is left.
        const scaled = Number(offer.amount) > 0 ? (decision.equity ?? offeredStake) * (decision.amount / Number(offer.amount)) : offeredStake;
        decision = { ...decision, equity: Math.min(stakeLeft, Math.round(scaled * 1000) / 1000) };
      } else if (decision.action === "accept" && offeredStake > stakeLeft + 0.0005) {
        // The investor asked for more stake than is left to sell, so the farmer offers what remains.
        decision = {
          action: "counter",
          amount: Number(offer.amount),
          equity: stakeLeft,
          fixedGain: null,
          duration: Number(offer.duration_months),
          message: `Only ${stakeLeft}% of the stake is still for sale. Could we do this amount for ${stakeLeft}%?`,
        };
      }
    }

    const botClient = createSupabaseClient(getEnv("NEXT_PUBLIC_SUPABASE_URL"), getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signIn = await botClient.auth.signInWithPassword({ email: farmer.email, password: botPassword(farmer.email) });
    if (signIn.error) return { replied: false, reason: `bot sign-in failed: ${signIn.error.message}` };

    const { error } = await (botClient as unknown as SupabaseClient).rpc("respond_offer", {
      p_offer_id: offerId,
      p_action: decision.action,
      p_amount: decision.action === "counter" ? decision.amount : null,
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
