import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SubpageShell } from "@/components/listings/subpage-shell";
import { ReviewPanel } from "@/components/reviews/review-panel";
import { loadInvestors, loadListing, loadReviews } from "@/lib/listing-data";
import { getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reviews" };

export default async function ReviewsPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing) notFound();
  const user = await getSessionUser();
  const [investors, reviews] = await Promise.all([loadInvestors(listing.id), loadReviews(listing.id)]);

  const reviewPhase: "during" | "after" | null =
    listing.status === "matured" ? "after" : ["active", "in_progress", "funded"].includes(listing.status) ? "during" : null;
  const isOwner = user?.id === listing.farmer_id;
  const holdsInvestment = Boolean(user && investors.some((row) => row.investor_id === user.id));
  const canReview = reviewPhase !== null && (isOwner || holdsInvestment);
  const mine = user ? (reviews.rows.find((row) => row.reviewer_id === user.id && row.phase === reviewPhase) ?? null) : null;

  return (
    <SubpageShell
      listingId={listing.id}
      projectTitle={listing.title}
      title="Reviews"
      description={
        reviews.average !== null
          ? `${reviews.average.toFixed(1)} out of 5 from ${reviews.count} ${reviews.count === 1 ? "review" : "reviews"}.`
          : "No reviews yet."
      }
    >
      <ReviewPanel
        listingId={listing.id}
        canReview={canReview}
        phase={reviewPhase}
        mine={mine ? { rating: mine.rating, comment: mine.comment } : null}
        reviews={reviews.rows}
        blockedReason={
          canReview
            ? null
            : reviewPhase === null
              ? "This project is not open for reviews right now."
              : user
                ? "Invest in this project to review it. You can review while you are invested and again after it matures."
                : null
        }
      />
    </SubpageShell>
  );
}
