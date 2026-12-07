import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Investment, Listing, Offer, Profile, Transaction, Wallet } from "@/lib/types";

/** Everything the portfolio pages show, loaded once for the signed-in farmer or investor. */
export async function loadPortfolio(profile: Profile) {
  const supabase = createClient() as unknown as SupabaseClient;
  const isFarmer = profile.role === "farmer";

  const [listingsResult, investmentsResult, offersResult, walletResult, transactionsResult] = await Promise.all([
    isFarmer
      ? supabase.from("listings").select("*").eq("farmer_id", profile.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Listing[] }),
    !isFarmer
      ? supabase.from("investments").select("*").eq("investor_id", profile.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Investment[] }),
    supabase
      .from("offers")
      .select("*")
      .eq(isFarmer ? "farmer_id" : "investor_id", profile.id)
      .order("created_at", { ascending: false }),
    supabase.from("wallets").select("*").eq("user_id", profile.id).maybeSingle(),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const listings = (listingsResult.data ?? []) as unknown as Listing[];
  const investments = (investmentsResult.data ?? []) as unknown as Investment[];
  const offers = (offersResult.data ?? []) as unknown as Offer[];

  const listingIds = [...new Set([...listings.map((l) => l.id), ...investments.map((i) => i.listing_id)])];
  const { data: joinedListings } = listingIds.length
    ? await supabase.from("listings").select("*").in("id", listingIds)
    : { data: [] as Listing[] };
  const listingMap = new Map(((joinedListings ?? []) as unknown as Listing[]).map((l) => [l.id, l]));

  const wallet = (walletResult.data ?? null) as Wallet | null;
  const available = Number(wallet?.balance ?? 0);
  const escrow = Number(wallet?.escrow_balance ?? 0);
  const negotiating = Number(wallet?.mediation_balance ?? 0);

  // Deposit credits create an internal ledger row; the pending row already shows the same payment.
  const transactions = ((transactionsResult.data ?? []) as unknown as Transaction[]).filter(
    (transaction) => !transaction.reference.startsWith("CR-")
  );

  return {
    supabase,
    isFarmer,
    listings,
    investments,
    offers,
    listingIds,
    listingMap,
    available,
    escrow,
    negotiating,
    transactions,
  };
}
