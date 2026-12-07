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
  const listings = await withVerifiedFirst(live);

  return <ListingsBrowser listings={listings} />;
}
