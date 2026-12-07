import type { SupabaseClient } from "@supabase/supabase-js";
import { isBotEmail } from "@/lib/bots";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OfferStatus } from "@/lib/types";

export type Conversation = {
  id: string;
  listingId: string;
  listingTitle: string;
  counterpartName: string;
  counterpartAvatar: string | null;
  counterpartRole: "Farmer" | "Investor";
  isBot: boolean;
  status: OfferStatus;
  amount: number;
  lastMessage: string | null;
  lastAt: string;
  lastFromMe: boolean;
  /** Messages from the other person that you have not opened yet. */
  unread: number;
};

/** Every negotiation the user takes part in, newest activity first. */
export async function loadConversations(client: unknown, userId: string): Promise<Conversation[]> {
  const supabase = client as SupabaseClient;
  const { data } = await supabase
    .from("offers")
    .select("id, listing_id, investor_id, farmer_id, amount, status, latest_message, updated_at, updated_by")
    .or(`investor_id.eq.${userId},farmer_id.eq.${userId}`)
    .order("updated_at", { ascending: false })
    .limit(100);
  const offers = (data ?? []) as {
    id: string;
    listing_id: string;
    investor_id: string;
    farmer_id: string;
    amount: number;
    status: OfferStatus;
    latest_message: string | null;
    updated_at: string;
    updated_by: string | null;
  }[];
  if (offers.length === 0) return [];

  // Names come from the server so a conversation always shows who is on the other side.
  const admin = createAdminClient() as unknown as SupabaseClient;
  const people = Array.from(new Set(offers.flatMap((offer) => [offer.investor_id, offer.farmer_id])));
  const listings = Array.from(new Set(offers.map((offer) => offer.listing_id)));
  const [{ data: peopleRows }, { data: listingRows }, { data: lastMessages }] = await Promise.all([
    admin.from("profiles").select("id, full_name, email, avatar_url").in("id", people),
    admin.from("listings").select("id, title").in("id", listings),
    admin
      .from("offer_messages")
      .select("offer_id, sender_id, body, created_at")
      .in("offer_id", offers.map((offer) => offer.id))
      .order("created_at", { ascending: false })
      .limit(400),
  ]);
  const nameById = new Map(((peopleRows ?? []) as { id: string; full_name: string; email: string; avatar_url: string | null }[]).map((row) => [row.id, row]));
  const titleById = new Map(((listingRows ?? []) as { id: string; title: string }[]).map((row) => [row.id, row.title]));
  const lastByOffer = new Map<string, { sender_id: string; body: string; created_at: string }>();
  for (const row of (lastMessages ?? []) as { offer_id: string; sender_id: string; body: string; created_at: string }[]) {
    if (!lastByOffer.has(row.offer_id)) lastByOffer.set(row.offer_id, row);
  }

  // Unread counts come from the user's own session, so they are always your own.
  const unreadByOffer = new Map<string, number>();
  try {
    const { data: unreadRows } = await supabase.rpc("unread_by_conversation");
    for (const row of (unreadRows ?? []) as { offer_id: string; unread: number }[]) {
      unreadByOffer.set(row.offer_id, Number(row.unread));
    }
  } catch {
    // The unread counters arrive with the latest SQL. Until then every conversation shows as read.
  }

  return offers.map((offer) => {
    const iAmInvestor = offer.investor_id === userId;
    const otherId = iAmInvestor ? offer.farmer_id : offer.investor_id;
    const other = nameById.get(otherId);
    const last = lastByOffer.get(offer.id);
    return {
      id: offer.id,
      listingId: offer.listing_id,
      listingTitle: titleById.get(offer.listing_id) ?? "Opportunity",
      counterpartName: other?.full_name ?? (iAmInvestor ? "Farmer" : "Investor"),
      counterpartAvatar: other?.avatar_url ?? null,
      counterpartRole: iAmInvestor ? "Farmer" : "Investor",
      isBot: isBotEmail(other?.email),
      status: offer.status,
      amount: Number(offer.amount),
      lastMessage: last?.body ?? offer.latest_message,
      lastAt: last?.created_at ?? offer.updated_at,
      lastFromMe: last ? last.sender_id === userId : offer.updated_by === userId,
      unread: unreadByOffer.get(offer.id) ?? 0,
    };
  });
}
