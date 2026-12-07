"use client";

import { VerifiedBadge } from "@/components/ui/verified-badge";
import * as React from "react";
import Link from "next/link";
import { Search, Sprout } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { TypeFilterChips, applyTypeFilter, type TypeFilterValue } from "@/components/listings/type-filter";
import { returnLabel } from "@/lib/listing-meta";
import { formatCurrency, percent } from "@/lib/utils";
import type { Listing } from "@/lib/types";

export type FeedListing = Listing & {
  farmer?: { full_name: string | null; city: string | null; state: string | null } | null;
};

export function OpportunitiesFeed({
  listings,
  heading = "Available opportunities",
  description = "Fund a small agro business and agree on terms directly with the farmer.",
}: {
  listings: FeedListing[];
  heading?: string;
  description?: string;
}) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [type, setType] = React.useState<TypeFilterValue>("all");

  const filtered = applyTypeFilter(listings, type).filter((listing) => {
    const matchesQuery = `${listing.title} ${listing.description} ${listing.location ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase());
    const matchesCategory = !category || listing.category === category;
    return matchesQuery && matchesCategory;
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{heading}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <p className="text-sm text-muted-foreground">{filtered.length} opportunities</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search opportunities"
            className="pl-9 bg-white/50"
            aria-label="Search opportunities"
          />
        </div>
        <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {LISTING_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </div>

      <TypeFilterChips value={type} onChange={setType} items={listings} />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title="No opportunities match"
          description="Try a different search or category."
        />
      ) : (
        <ul className="divide-y divide-black/15 border-y border-black/15">
          {filtered.map((listing) => {
            const raised = percent(Number(listing.amount_raised), Number(listing.amount_requested));
            return (
              <li key={listing.id}>
                <Link
                  href={`/listings/${listing.id}`}
                  className="group block px-1 py-4 transition-colors hover:bg-white/35"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold leading-snug group-hover:underline">
                        {listing.title}
                        {listing.company_verified ? <VerifiedBadge className="ml-1.5" /> : null}
                      </h3>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {listing.category} · <span className="font-medium text-foreground/80">{returnLabel(listing)}</span> ·{" "}
                        {listing.location || listing.farmer?.state || "Nigeria"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-muted-foreground">Ask</p>
                      <p className="text-base font-semibold tabular-nums">{formatCurrency(listing.amount_requested, { compact: true })}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress value={raised} className="h-1.5 flex-1" />
                    <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">{raised}%</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
