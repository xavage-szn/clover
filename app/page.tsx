import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowRight, Landmark, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/layout/app-shell";
import { PublicHeader } from "@/components/layout/public-header";
import { OpportunitiesFeed, type FeedListing } from "@/components/listings/opportunities-feed";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Listing, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadListings(): Promise<FeedListing[]> {
  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("listings")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const listings = (data ?? []) as unknown as Listing[];
  if (!listings.length) return listings.map((listing) => ({ ...listing, farmer: null }));

  const farmerIds = [...new Set(listings.map((listing) => listing.farmer_id))];
  const { data: farmers } = await supabase
    .from("profiles")
    .select("id, full_name, city, state")
    .in("id", farmerIds);
  const farmerMap = new Map(
    ((farmers ?? []) as unknown as Pick<Profile, "id" | "full_name" | "city" | "state">[]).map(
      (farmer) => [farmer.id, farmer]
    )
  );

  return listings.map((listing) => ({
    ...listing,
    farmer: farmerMap.get(listing.farmer_id) ?? null,
  }));
}

function Intro({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6 border-b border-black/10 pb-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Offchain P2P agro investment
        </p>
        <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          Grow together. Prosper together.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Send an offer with your own terms, negotiate directly with the farmer, and keep every naira
          visible until both sides agree.
        </p>
      </div>
      {!signedIn ? (
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/signup">Create an account <ArrowRight /></Link>
          </Button>
          <Button asChild variant="outline" className="bg-white/80">
            <Link href="/signin">Sign in</Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <span className="flex items-center gap-2 rounded-full border border-black bg-white/80 px-3 py-1.5 text-xs font-medium">
            <Wallet className="size-3.5" /> Negotiate your own terms
          </span>
          <span className="flex items-center gap-2 rounded-full border border-black bg-white/80 px-3 py-1.5 text-xs font-medium">
            <Landmark className="size-3.5" /> Escrow protected
          </span>
          <span className="flex items-center gap-2 rounded-full border border-black bg-white/80 px-3 py-1.5 text-xs font-medium">
            <ShieldCheck className="size-3.5" /> Verified farms
          </span>
        </div>
      )}
    </div>
  );
}

export default async function HomePage() {
  const profile = await getProfile().catch(() => null);
  const listings = await loadListings();

  if (profile) {
    const walletResult = await (createClient() as unknown as SupabaseClient)
      .from("wallets")
      .select("balance")
      .eq("user_id", profile.id)
      .maybeSingle();
    const balance = Number((walletResult.data as { balance?: number } | null)?.balance ?? 0);

    return (
      <AppShell profile={profile} balance={balance}>
        <div className="space-y-8">
          <Intro signedIn />
          <OpportunitiesFeed listings={listings} />
        </div>
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-transparent">
      <PublicHeader />
      <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <Intro signedIn={false} />
        <OpportunitiesFeed listings={listings} />
      </main>
    </div>
  );
}
