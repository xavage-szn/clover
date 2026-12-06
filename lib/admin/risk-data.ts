import type { SupabaseClient } from "@supabase/supabase-js";
import { averageRating, computeRisk, type RiskBreakdown } from "@/lib/admin/risk";
import type { Listing, Review } from "@/lib/types";

export type ListingRisk = {
  listing: Listing;
  reviewCount: number;
  average: number | null;
  risk: RiskBreakdown;
};

export type FarmerRisk = {
  farmerId: string;
  projects: number;
  reviewCount: number;
  average: number | null;
  risk: RiskBreakdown;
};

/** Loads reviews, disputes and funding requests once and scores every project and farmer. */
export async function loadRisk(admin: SupabaseClient, limit = 500) {
  const [listingsResult, reviewsResult, disputesResult, requestsResult] = await Promise.all([
    admin.from("listings").select("*").order("created_at", { ascending: false }).limit(limit),
    admin.from("reviews").select("*").order("created_at", { ascending: false }).limit(2000),
    admin.from("disputes").select("listing_id").not("listing_id", "is", null),
    admin.from("disbursement_requests").select("listing_id, status").in("status", ["disbursed", "approved", "rejected"]),
  ]);

  const listings = (listingsResult.data ?? []) as unknown as Listing[];
  const reviews = (reviewsResult.data ?? []) as unknown as Review[];

  const ratingsByListing = new Map<string, number[]>();
  for (const review of reviews) {
    const list = ratingsByListing.get(review.listing_id) ?? [];
    // Reviews from the farmer rate their own project, so only investors count towards the score.
    if (review.reviewer_role === "investor") list.push(review.rating);
    ratingsByListing.set(review.listing_id, list);
  }
  const disputesByListing = new Map<string, number>();
  for (const row of (disputesResult.data ?? []) as { listing_id: string }[]) {
    disputesByListing.set(row.listing_id, (disputesByListing.get(row.listing_id) ?? 0) + 1);
  }
  const requestsByListing = new Map<string, { approved: number; rejected: number }>();
  for (const row of (requestsResult.data ?? []) as { listing_id: string; status: string }[]) {
    const entry = requestsByListing.get(row.listing_id) ?? { approved: 0, rejected: 0 };
    if (row.status === "rejected") entry.rejected += 1;
    else entry.approved += 1;
    requestsByListing.set(row.listing_id, entry);
  }

  const projects: ListingRisk[] = listings.map((listing) => {
    const ratings = ratingsByListing.get(listing.id) ?? [];
    const requests = requestsByListing.get(listing.id) ?? { approved: 0, rejected: 0 };
    return {
      listing,
      reviewCount: ratings.length,
      average: averageRating(ratings),
      risk: computeRisk({
        ratings,
        disputes: disputesByListing.get(listing.id) ?? 0,
        requestsApproved: requests.approved,
        requestsRejected: requests.rejected,
        raised: Number(listing.amount_raised),
        poolValue: listing.status === "in_progress" ? Number(listing.pool_value) : Number(listing.amount_raised),
      }),
    };
  });

  const byFarmer = new Map<string, ListingRisk[]>();
  for (const project of projects) {
    const list = byFarmer.get(project.listing.farmer_id) ?? [];
    list.push(project);
    byFarmer.set(project.listing.farmer_id, list);
  }
  const farmers: FarmerRisk[] = [...byFarmer.entries()].map(([farmerId, list]) => {
    const ratings = list.flatMap((item) => ratingsByListing.get(item.listing.id) ?? []);
    const disputes = list.reduce((sum, item) => sum + (disputesByListing.get(item.listing.id) ?? 0), 0);
    const approved = list.reduce((sum, item) => sum + (requestsByListing.get(item.listing.id)?.approved ?? 0), 0);
    const rejected = list.reduce((sum, item) => sum + (requestsByListing.get(item.listing.id)?.rejected ?? 0), 0);
    return {
      farmerId,
      projects: list.length,
      reviewCount: ratings.length,
      average: averageRating(ratings),
      risk: computeRisk({
        ratings,
        disputes,
        requestsApproved: approved,
        requestsRejected: rejected,
        raised: list.reduce((sum, item) => sum + Number(item.listing.amount_raised), 0),
        poolValue: list.reduce(
          (sum, item) => sum + (item.listing.status === "in_progress" ? Number(item.listing.pool_value) : Number(item.listing.amount_raised)),
          0
        ),
      }),
    };
  });

  return { projects, farmers, reviews };
}
