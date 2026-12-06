import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { ListingWithFarmer } from "@/lib/types";
import { withBotFlag } from "@/lib/bots";
import { DEMO_LISTINGS } from "@/lib/mock/explore-listings";
import { ListingsBrowser } from "./listings-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Browse opportunities",
  description: "Explore verified agro investment opportunities on Clover.",
};

export default async function ListingsPage() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("listings")
    .select("*, profiles(id, full_name, avatar_url, city, state, email)")
    .in("status", ["active", "in_progress", "matured"])
    .order("created_at", { ascending: false });

  const live = error
    ? []
    : ((data ?? []) as unknown as (ListingWithFarmer & { profiles: { email?: string | null } | null })[]).map(
        (row) => withBotFlag(row) as unknown as ListingWithFarmer
      );
  // Real opportunities first. Demo opportunities that are not stored in the database yet are
  // added as display-only stubs so the marketplace is never empty.
  const liveIds = new Set(live.map((listing) => listing.id));
  const listings = [...live, ...DEMO_LISTINGS.filter((listing) => !liveIds.has(listing.id))];

  return <ListingsBrowser listings={listings} />;
}
