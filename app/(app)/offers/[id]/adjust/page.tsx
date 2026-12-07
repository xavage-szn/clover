import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import type { Listing, Offer } from "@/lib/types";
import { AdjustTermsForm } from "./adjust-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Adjust terms" };

export default async function AdjustTermsPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/offers/${params.id}/adjust`)}`);

  const supabase = createClient();
  const { data } = await supabase.from("offers").select("*").eq("id", params.id).maybeSingle();
  const offer = data as unknown as Offer | null;
  if (!offer || (offer.investor_id !== user.id && offer.farmer_id !== user.id)) notFound();
  if (offer.status !== "pending" && offer.status !== "countered") redirect(`/messages/${offer.id}`);

  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data: listingData } = await admin.from("listings").select("*").eq("id", offer.listing_id).maybeSingle();
  const listing = listingData as unknown as Listing | null;
  if (!listing) notFound();

  const isFarmer = user.id === offer.farmer_id;
  const maxAmount = Math.max(0, Number(listing.amount_requested) - Number(listing.amount_raised));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link href={`/messages/${offer.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Back to the conversation
      </Link>
      <header className="mt-4 mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Adjust terms</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{listing.title}</h1>
      </header>
      <AdjustTermsForm
        offerId={offer.id}
        fundingModel={listing.funding_model}
        isFarmer={isFarmer}
        amount={Number(offer.amount)}
        equityOffered={offer.equity_offered === null ? null : Number(offer.equity_offered)}
        fixedGainRate={offer.fixed_gain_rate === null ? null : Number(offer.fixed_gain_rate)}
        durationMonths={offer.duration_months}
        maxAmount={maxAmount}
      />
    </div>
  );
}
