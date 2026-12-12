import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { ListingWithFarmer } from "@/lib/types";
import { withBotFlag } from "@/lib/bots";
import { withVerifiedFirst } from "@/lib/verified";
import { ListingsBrowser } from "./listings-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Browse opportunities",
  description: "Explore verified agro investment opportunities on Clover.",
};

export default async function ListingsPage() {
  const supabase = createClient();
  // Open and running projects come first. Finished ones are only the most recent few, because loading
  // every project ever made on each visit is what slows the site down and burns the database's data allowance.
  const columns = "*, profiles(id, full_name, avatar_url, city, state, email)";
  const [openResult, finishedResult] = await Promise.all([
    supabase.from("listings").select(columns).in("status", ["active", "in_progress"]).order("created_at", { ascending: false }).limit(150),
    supabase.from("listings").select(columns).eq("status", "matured").order("created_at", { ascending: false }).limit(30),
  ]);
  const error = openResult.error;
  const data = [...(openResult.data ?? []), ...(finishedResult.data ?? [])];

  const live = error
    ? []
    : ((data ?? []) as unknown as (ListingWithFarmer & { profiles: { email?: string | null } | null })[]).map(
        (row) => withBotFlag(row) as unknown as ListingWithFarmer
      );
  const listings = await withVerifiedFirst(live);

  return <ListingsBrowser listings={listings} />;
}
