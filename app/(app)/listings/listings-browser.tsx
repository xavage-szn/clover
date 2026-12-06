"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock3,
  MapPin,
  RotateCcw,
  Search,
  SearchX,
  Sprout,
  TrendingUp,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { isDemoListingId } from "@/lib/mock/explore-listings";
import type { ListingWithFarmer } from "@/lib/types";
import { formatCurrency, percent, truncate } from "@/lib/utils";

function expectedReturn(listing: ListingWithFarmer) {
  if (listing.funding_model === "equity") {
    return listing.equity_offered ? `${listing.equity_offered}% equity` : "Equity stake";
  }
  return listing.fixed_gain_rate ? `${listing.fixed_gain_rate}% fixed gain` : "Fixed gain";
}

function locationOf(listing: ListingWithFarmer) {
  if (listing.location) return listing.location;
  const farmerLocation = [listing.profiles?.city, listing.profiles?.state]
    .filter(Boolean)
    .join(", ");
  return farmerLocation || "Nigeria";
}

export function ListingsBrowser({ listings }: { listings: ListingWithFarmer[] }) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [model, setModel] = React.useState("all");

  const filtered = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    return listings.filter((listing) => {
      if (category !== "all" && listing.category !== category) return false;
      if (model !== "all" && listing.funding_model !== model) return false;
      if (!term) return true;
      return [
        listing.title,
        listing.description,
        listing.category,
        listing.location ?? "",
        listing.profiles?.full_name ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [listings, query, category, model]);

  const hasFilters = query !== "" || category !== "all" || model !== "all";

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setModel("all");
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Clover marketplace
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Invest in growing agriculture
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Discover vetted farm opportunities, choose a funding model that fits you, and track
            every naira from investment to disbursement.
          </p>
        </div>
        <div className="rounded-md border bg-secondary/40 px-4 py-2 text-sm">
          <span className="font-semibold">{filtered.length}</span>{" "}
          {filtered.length === 1 ? "opportunity" : "opportunities"}
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by title, location or farmer"
            aria-label="Search opportunities"
            className="pl-9"
          />
        </div>
        <Select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Filter by category"
          className="sm:w-56"
        >
          <option value="all">All categories</option>
          {LISTING_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <Select
          value={model}
          onChange={(event) => setModel(event.target.value)}
          aria-label="Filter by funding model"
          className="sm:w-48"
        >
          <option value="all">All funding models</option>
          <option value="equity">Equity</option>
          <option value="fixed_gain">Fixed gain</option>
        </Select>
        {hasFilters ? (
          <Button type="button" variant="ghost" onClick={resetFilters} className="sm:w-auto">
            <RotateCcw />
            Reset
          </Button>
        ) : null}
      </div>

      {filtered.length > 0 ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((listing) => {
            const progress = percent(listing.amount_raised, listing.amount_requested);
            return (
              <Link key={listing.id} href={`/listings/${listing.id}`} className="group block">
                <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="text-[11px]">
                          {listing.category}
                        </Badge>
                        {isDemoListingId(listing.id) ? (
                          <Badge variant="outline" className="text-[11px]">
                            Demo
                          </Badge>
                        ) : null}
                      </div>
                      <Badge
                        variant={listing.funding_model === "equity" ? "outline" : "default"}
                        className="gap-1 text-[11px]"
                      >
                        {listing.funding_model === "equity" ? <Sprout /> : <TrendingUp />}
                        {listing.funding_model === "equity" ? "Equity" : "Fixed gain"}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 line-clamp-2 text-lg group-hover:underline">
                      {listing.title}
                    </CardTitle>
                    <CardDescription className="line-clamp-2">
                      {truncate(listing.description, 180)}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                        <MapPin className="size-4 shrink-0" />
                        <span className="truncate">{locationOf(listing)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock3 className="size-4 shrink-0" />
                        <span>{listing.duration_months} months</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-md border bg-secondary/40 px-3 py-2 text-sm">
                      <span className="text-muted-foreground">Expected return</span>
                      <span className="font-semibold">{expectedReturn(listing)}</span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          {formatCurrency(listing.amount_raised)} raised
                        </span>
                        <span className="font-medium">
                          {progress}% of {formatCurrency(listing.amount_requested, { compact: true })}
                        </span>
                      </div>
                      <Progress value={progress} />
                    </div>
                  </CardContent>

                  <CardFooter className="justify-between gap-3 border-t pt-4">
                    <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <Avatar
                        name={listing.profiles?.full_name}
                        src={listing.profiles?.avatar_url}
                        className="size-6 text-[10px]"
                      />
                      <span className="truncate">
                        {listing.profiles?.full_name ?? "Clover farmer"}
                      </span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium">
                      View
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </CardFooter>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState
          className="mt-6"
          icon={listings.length === 0 ? Sprout : SearchX}
          title={listings.length === 0 ? "No open opportunities yet" : "No matching opportunities"}
          description={
            listings.length === 0
              ? "New opportunities appear here once Clover approves them. Check back soon."
              : "Try a different search term or clear the filters to see every open opportunity."
          }
          action={
            hasFilters ? (
              <Button type="button" variant="outline" onClick={resetFilters}>
                <RotateCcw />
                Clear filters
              </Button>
            ) : null
          }
        />
      )}
    </div>
  );
}
