import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Star } from "lucide-react";
import { PortfolioSubpage } from "@/components/portfolio/portfolio-subpage";
import { EmptyState } from "@/components/ui/empty-state";
import { StarRating } from "@/components/reviews/star-rating";
import { loadPortfolio } from "@/lib/portfolio-data";
import { getProfile } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reviews" };

type ReviewItem = {
  id: string;
  listing_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_role: string;
  profiles: { full_name: string } | null;
};

export default async function PortfolioReviewsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin");
  if (profile.role === "admin") redirect("/admin");

  const { supabase, isFarmer, listingIds, listingMap } = await loadPortfolio(profile);

  const { data } = listingIds.length
    ? await supabase
        .from("reviews")
        .select("id, listing_id, rating, comment, created_at, reviewer_role, profiles:reviewer_id(full_name)")
        .in("listing_id", listingIds)
        .order("created_at", { ascending: false })
        .limit(60)
    : { data: [] };
  const reviews = (data ?? []) as unknown as ReviewItem[];
  const average = reviews.length ? reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length : null;

  return (
    <PortfolioSubpage
      title="Reviews"
      description={
        average !== null
          ? `${average.toFixed(1)} out of 5 from ${reviews.length} ${reviews.length === 1 ? "review" : "reviews"} ${
              isFarmer ? "on your opportunities" : "on the opportunities you funded"
            }.`
          : "No reviews yet."
      }
    >
      {reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews yet"
          description={
            isFarmer
              ? "Reviews from your investors show up here."
              : "Open an opportunity you funded to leave a review."
          }
        />
      ) : (
        <ul className="divide-y divide-black/10 border-y border-black/10">
          {reviews.map((review) => (
            <li key={review.id} className="space-y-1.5 py-4">
              <div className="flex items-center justify-between gap-3">
                <StarRating value={review.rating} size="sm" />
                <span className="text-xs text-muted-foreground">{formatDate(review.created_at)}</span>
              </div>
              <Link
                href={`/listings/${review.listing_id}/reviews`}
                className="block truncate text-sm font-medium hover:underline"
              >
                {listingMap.get(review.listing_id)?.title ?? "Opportunity"}
              </Link>
              {review.comment ? <p className="text-sm">{review.comment}</p> : null}
              <p className="text-xs text-muted-foreground">
                {review.profiles?.full_name ?? (review.reviewer_role === "farmer" ? "The farmer" : "An investor")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </PortfolioSubpage>
  );
}
