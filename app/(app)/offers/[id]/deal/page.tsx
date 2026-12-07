import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import { StageBadge } from "@/components/listings/stage-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import type { Listing, Offer } from "@/lib/types";
import { formatCurrency, formatDateTime, formatRuntime } from "@/lib/utils";
import { OfferResponsePanel, OfferStatusPill } from "../../offer-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Deal terms" };

/** The deal on one page: what is agreed so far, and the accept, adjust and reject controls. */
export default async function DealPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/offers/${params.id}/deal`)}`);

  const supabase = createClient();
  const { data } = await supabase.from("offers").select("*").eq("id", params.id).maybeSingle();
  const offer = data as unknown as Offer | null;
  if (!offer || (offer.investor_id !== user.id && offer.farmer_id !== user.id)) notFound();

  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data: listingData } = await admin.from("listings").select("*").eq("id", offer.listing_id).maybeSingle();
  const listing = listingData as unknown as Listing | null;

  const iAmFarmer = user.id === offer.farmer_id;
  const isOpen = offer.status === "pending" || offer.status === "countered";
  const isLoan = listing?.funding_model === "fixed_gain";
  const termsLabel = isLoan ? "Interest" : listing?.funding_model === "shares" ? "Shares" : "Equity";
  const returnTerms =
    listing?.funding_model === "shares"
      ? `${formatCurrency(Number(listing.share_price))} per share`
      : offer.equity_offered !== null
        ? `${offer.equity_offered}% equity`
        : offer.fixed_gain_rate !== null
          ? `${offer.fixed_gain_rate}% interest`
          : "To be agreed";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link href={`/messages/${offer.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Back to the conversation
      </Link>

      <header className="mt-4 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <OfferStatusPill status={offer.status} />
          {listing ? <StageBadge listing={listing} /> : null}
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{listing?.title ?? "Deal terms"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Started {formatDateTime(offer.created_at)}</p>
      </header>

      <div className="space-y-5">
        <Card className="bg-white/85 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Terms right now</CardTitle>
            <CardDescription>What you are both negotiating from.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-5 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(offer.amount)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{termsLabel}</p>
              <p className="mt-1 text-lg font-semibold">{returnTerms}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Runs for</p>
              <p className="mt-1 text-lg font-semibold">{listing ? formatRuntime(listing.duration_minutes) : "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Updated</p>
              <p className="mt-1 text-lg font-semibold">
                {new Date(offer.updated_at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            {listing ? (
              <Link href={`/listings/${listing.id}`} className="col-span-full inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
                View opportunity <ArrowUpRight className="size-3" />
              </Link>
            ) : null}
          </CardContent>
        </Card>

        {isOpen ? (
          <OfferResponsePanel
            key={`${offer.id}-${offer.updated_at}`}
            offerId={offer.id}
            status={offer.status}
            isFarmer={iAmFarmer}
            canAct
            waitingOnOther={offer.updated_by === user.id}
            fundingModel={listing?.funding_model ?? "equity"}
            currentTerms={{
              amount: Number(offer.amount),
              equityOffered: offer.equity_offered === null ? null : Number(offer.equity_offered),
              fixedGainRate: offer.fixed_gain_rate === null ? null : Number(offer.fixed_gain_rate),
              durationMonths: offer.duration_months,
            }}
          />
        ) : (
          <Card className="bg-white/90 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4" />
                {offer.status === "accepted" ? "Offer accepted" : "Offer rejected"}
              </CardTitle>
              <CardDescription>
                {offer.status === "accepted"
                  ? "The agreed deal is recorded and your contract is ready under Contracts."
                  : "This negotiation is closed. The reserved funds were returned to the investor's wallet."}
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
}
