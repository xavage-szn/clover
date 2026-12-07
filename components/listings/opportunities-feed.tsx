"use client";

import { VerifiedBadge } from "@/components/ui/verified-badge";
import { StageBadge } from "@/components/listings/stage-badge";
import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin, Search, Sprout } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { TypeFilterChips, applyTypeFilter, type TypeFilterValue } from "@/components/listings/type-filter";
import { fundingLabel, isNewListing, returnLabel } from "@/lib/listing-meta";
import { formatCurrency, formatRuntime, percent } from "@/lib/utils";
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
                  className="group grid gap-4 px-2 py-6 transition-colors hover:bg-white/35 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-8"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{listing.category}</Badge>
                      <Badge variant={listing.funding_model === "fixed_gain" ? "default" : "outline"}>
                        {fundingLabel(listing.funding_model, listing.company_id)}
                      </Badge>
                      <StageBadge listing={listing} />
                      {isNewListing(listing.created_at) ? <Badge variant="success">New</Badge> : null}
                    </div>
                    <h3 className="mt-3 line-clamp-2 text-lg font-semibold leading-snug group-hover:underline">
                      {listing.title}
                      {listing.company_verified ? <VerifiedBadge className="ml-1.5" /> : null}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{listing.description}</p>
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <p className="flex items-center gap-1.5 text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {listing.location || listing.farmer?.state || "Nigeria"}
                    </p>
                    <p className="font-semibold">
                      {returnLabel(listing)}
                      <span className="font-normal text-muted-foreground"> · {formatRuntime(listing.duration_minutes)} run</span>
                    </p>
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-semibold tabular-nums">
                        {formatCurrency(listing.amount_raised, { compact: true })}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        of {formatCurrency(listing.amount_requested, { compact: true })}
                      </span>
                    </div>
                    <Progress value={raised} />
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium">
                      View opportunity <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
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
