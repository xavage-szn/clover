import type { MobileOpportunity } from "@/components/mobile/investment-card";
import { fundingLabel, returnLabel } from "@/lib/listing-meta";
import type { Listing } from "@/lib/types";
import { formatRuntime } from "@/lib/utils";

/** The mobile card shape for a real listing. */
export function toOpportunity(listing: Listing): MobileOpportunity {
  return {
    id: listing.id,
    name: listing.title,
    category: listing.category,
    location: listing.location ?? "Nigeria",
    description: listing.description,
    image: listing.image_urls?.[0] ?? "/clover-sprout.png",
    target: Number(listing.amount_requested),
    raised: Number(listing.amount_raised),
    ownership: returnLabel(listing),
    minimum: 1000,
    duration: `Runs ${formatRuntime(listing.duration_minutes)}`,
    href: `/listings/${listing.id}`,
    badge: fundingLabel(listing.funding_model, listing.company_id),
    verified: Boolean(listing.company_verified),
    // Share offerings stay open until sold out, so there is no closing countdown.
    windowEnds: listing.status === "active" && !listing.company_id ? listing.funding_ends_at : null,
  };
}
