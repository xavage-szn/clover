import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DisputeForm } from "./dispute-form";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function NewDisputePage({ searchParams }: { searchParams?: { listing?: string } }) {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin");

  const supabase = createClient() as unknown as SupabaseClient;
  const options: { id: string; label: string }[] = [];

  if (profile.role === "farmer" || profile.role === "admin") {
    const { data: own } = await supabase
      .from("listings")
      .select("id,title")
      .eq("farmer_id", profile.id);
    for (const listing of own ?? []) {
      options.push({ id: listing.id, label: `${listing.title} (your opportunity)` });
    }
  }

  if (profile.role === "investor" || profile.role === "admin") {
    const { data: investments } = await supabase
      .from("investments")
      .select("listing_id")
      .eq("investor_id", profile.id);
    const ids = Array.from(new Set((investments ?? []).map((item) => item.listing_id)));
    if (ids.length) {
      const { data: backed } = await supabase.from("listings").select("id,title").in("id", ids);
      for (const listing of backed ?? []) {
        if (!options.some((option) => option.id === listing.id)) {
          options.push({ id: listing.id, label: `${listing.title} (you invested)` });
        }
      }
    }
  }

  // Coming from an opportunity's Dispute button: that opportunity is preselected.
  const wanted = typeof searchParams?.listing === "string" ? searchParams.listing : "";
  if (wanted && !options.some((option) => option.id === wanted)) {
    const { data: listing } = await supabase.from("listings").select("id,title").eq("id", wanted).maybeSingle();
    if (listing) options.push({ id: listing.id, label: listing.title });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/disputes"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft />
        Back to disputes
      </Link>

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Raise a dispute</h1>
        <p className="text-sm text-muted-foreground">
          Tell us what went wrong. An admin will review it and reply with a resolution.
        </p>
      </header>

      <DisputeForm listings={options} initialListingId={options.some((option) => option.id === wanted) ? wanted : ""} />
    </div>
  );
}
