import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { ListingWithFarmer } from "@/lib/types";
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
    .select("*, profiles(id, full_name, avatar_url, city, state)")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const listings = error ? [] : ((data ?? []) as unknown as ListingWithFarmer[]);

  return <ListingsBrowser listings={listings} />;
}
