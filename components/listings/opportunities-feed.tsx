"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin, Search, Sprout } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { cn, formatCurrency, percent } from "@/lib/utils";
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
  const [model, setModel] = React.useState("");

  const filtered = listings.filter((listing) => {
    const matchesQuery = `${listing.title} ${listing.description} ${listing.location ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase());
    const matchesCategory = !category || listing.category === category;
    const matchesModel = !model || listing.funding_model === model;
    return matchesQuery && matchesCategory && matchesModel;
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

      <div className="grid gap-3 sm:grid-cols-[1fr_200px_180px]">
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
        <Select value={model} onChange={(event) => setModel(event.target.value)} aria-label="Funding model">
          <option value="">All models</option>
          <option value="equity">Equity</option>
          <option value="fixed_gain">Fixed gain</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title="No opportunities match"
          description="Try a different search or category."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((listing, index) => {
            const raised = percent(Number(listing.amount_raised), Number(listing.amount_requested));
            return (
              <Card
                key={listing.id}
                className={cn(
                  "animate-fade-up bg-white/50 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:shadow-lg",
                  index > 5 && "animation-delay-100"
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <Badge variant="secondary">{listing.category}</Badge>
                    <Badge variant={listing.funding_model === "equity" ? "default" : "outline"}>
                      {listing.funding_model === "equity" ? "Equity" : "Fixed gain"}
                    </Badge>
                  </div>
                  <CardTitle className="mt-3 line-clamp-2 text-lg leading-snug">
                    <Link href={`/listings/${listing.id}`} className="hover:underline">
                      {listing.title}
                    </Link>
                  </CardTitle>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{listing.description}</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-semibold tabular-nums">
                        {formatCurrency(listing.amount_raised)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        of {formatCurrency(listing.amount_requested)}
                      </span>
                    </div>
                    <Progress value={raised} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3" />
                      {listing.location || listing.farmer?.state || "Nigeria"}
                    </span>
                    <span>
                      {listing.funding_model === "equity"
                        ? `${listing.equity_offered ?? 0}% equity`
                        : `${listing.fixed_gain_rate ?? 0}% gain`}
                      {" · "}
                      {listing.duration_months} mo
                    </span>
                  </div>
                  <Button asChild variant="outline" className="w-full bg-white/50">
                    <Link href={`/listings/${listing.id}`}>
                      View opportunity <ArrowUpRight className="size-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
