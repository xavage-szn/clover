import type { SupabaseClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";
import type { ReviewRow } from "@/components/reviews/review-panel";
import type { RequestWithTally } from "@/components/simulation/project-dashboard";
import { isBotEmail, withBotFlag } from "@/lib/bots";
import { isRunning } from "@/lib/listing-meta";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DisbursementRequest, Investment, ListingWithFarmer, PoolEvent } from "@/lib/types";

export type InvestorRow = {
  id: string;
  investor_id: string;
  amount: number;
  units: number;
  unit_price: number | null;
  stake_pct: number | null;
  is_bot?: boolean;
  dividends_received: number;
  settled_amount: number | null;
  status: Investment["status"];
  created_at: string;
  profiles: { id: string; full_name: string } | null;
};

/** The opportunity with its farmer, or null when it does not exist. */
export async function loadListing(id: string): Promise<ListingWithFarmer | null> {
  const supabase = createClient();
  const { data } = await supabase
    .from("listings")
    .select("*, profiles(id, full_name, avatar_url, city, state, email)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return withBotFlag(
    data as unknown as ListingWithFarmer & { profiles: { email?: string | null } | null }
  ) as unknown as ListingWithFarmer;
}

/** Everyone who invested, with names. Names come from the server so the list is the same for every viewer. */
export async function loadInvestors(listingId: string): Promise<InvestorRow[]> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data } = await db
    .from("investments")
    .select("id, investor_id, amount, units, unit_price, stake_pct, dividends_received, settled_amount, status, created_at, profiles(id, full_name, email)")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as (Omit<InvestorRow, "profiles"> & {
    profiles: { id: string; full_name: string; email: string | null } | null;
  })[])
    .filter((row) => row.status !== "cancelled")
    .map((row) => ({
      ...row,
      is_bot: isBotEmail(row.profiles?.email),
      profiles: row.profiles ? { id: row.profiles.id, full_name: row.profiles.full_name } : null,
    }));
}

/** Pool history and funding proposals for a running or finished project. */
export async function loadRunningData(listing: { id: string; status: string }) {
  const supabase = createClient();
  let events: PoolEvent[] = [];
  let requests: RequestWithTally[] = [];
  if (!isRunning(listing.status)) return { events, requests };

  const [eventsResult, requestsResult] = await Promise.all([
    supabase.from("pool_events").select("*").eq("listing_id", listing.id).order("created_at", { ascending: true }).limit(200),
    supabase.from("disbursement_requests").select("*").eq("listing_id", listing.id).order("created_at", { ascending: false }).limit(10),
  ]);
  events = (eventsResult.data ?? []) as unknown as PoolEvent[];
  const rawRequests = (requestsResult.data ?? []) as unknown as DisbursementRequest[];
  const ids = rawRequests.map((request) => request.id);
  const { data: votes } = ids.length
    ? await supabase.from("disbursement_votes").select("request_id, vote").in("request_id", ids)
    : { data: [] };
  const tally = new Map<string, { approve: number; reject: number }>();
  for (const row of (votes ?? []) as unknown as { request_id: string; vote: string }[]) {
    const entry = tally.get(row.request_id) ?? { approve: 0, reject: 0 };
    if (row.vote === "approve") entry.approve += 1;
    else entry.reject += 1;
    tally.set(row.request_id, entry);
  }
  requests = rawRequests.map((request) => ({ ...request, ...(tally.get(request.id) ?? { approve: 0, reject: 0 }) }));
  return { events, requests };
}

export type ReviewData = {
  rows: (ReviewRow & { reviewer_id: string })[];
  average: number | null;
  count: number;
};

export async function loadReviews(listingId: string): Promise<ReviewData> {
  const supabase = createClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, reviewer_id, reviewer_role, phase, rating, comment, created_at, profiles:reviewer_id(full_name)")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: false })
    .limit(50);
  const rows = ((data ?? []) as unknown as (Omit<ReviewRow, "reviewer_name"> & {
    reviewer_id: string;
    profiles: { full_name: string } | null;
  })[]).map((row) => ({
    id: row.id,
    reviewer_name: row.profiles?.full_name ?? (row.reviewer_role === "farmer" ? "The farmer" : "An investor"),
    reviewer_role: row.reviewer_role,
    phase: row.phase,
    rating: row.rating,
    comment: row.comment,
    created_at: row.created_at,
    reviewer_id: row.reviewer_id,
  }));
  const count = rows.length;
  const average = count > 0 ? rows.reduce((sum, row) => sum + row.rating, 0) / count : null;
  return { rows, average, count };
}

/** Which conversation, if any, this user has with the farmer about this opportunity. */
export async function findConversation(listingId: string, user: User | null) {
  if (!user) return { href: "/messages", unread: 0, hasConversation: false };
  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("offers")
    .select("id")
    .eq("listing_id", listingId)
    .or(`investor_id.eq.${user.id},farmer_id.eq.${user.id}`)
    .order("updated_at", { ascending: false })
    .limit(1);
  const offerId = ((data ?? []) as { id: string }[])[0]?.id ?? null;
  if (!offerId) return { href: "/messages", unread: 0, hasConversation: false };
  let unread = 0;
  try {
    const { data: rows } = await supabase.rpc("unread_by_conversation");
    unread = Number(((rows ?? []) as { offer_id: string; unread: number }[]).find((row) => row.offer_id === offerId)?.unread ?? 0);
  } catch {
    unread = 0;
  }
  return { href: `/messages/${offerId}`, unread, hasConversation: true };
}
