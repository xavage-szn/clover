import { withVerifiedFirst } from "@/lib/verified";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";
import { InvestExplorer } from "./invest-explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invest",
  description: "Explore live agro investment opportunities on Clover.",
};

export default async function InvestPage() {
  const supabase = createClient();
  const { data } = await supabase
    .from("listings")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(60);

  return <InvestExplorer listings={await withVerifiedFirst((data ?? []) as unknown as Listing[])} />;
}
