import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";
import { WishlistView } from "./wishlist-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wishlist",
  description: "Opportunities you have saved on Clover.",
};

export default async function WishlistPage() {
  const supabase = createClient();
  const { data } = await supabase
    .from("listings")
    .select("*")
    .in("status", ["active", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(200);

  return <WishlistView listings={(data ?? []) as unknown as Listing[]} />;
}
