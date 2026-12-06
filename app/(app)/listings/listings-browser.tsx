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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { Countdown } from "@/components/simulation/countdown";
import { TypeFilterChips, applyTypeFilter, type TypeFilterValue } from "@/components/listings/type-filter";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { fundingLabel, isNewListing, returnLabel } from "@/lib/listing-meta";
import { BotBadge } from "@/components/offers/bot-watcher";
import { isDemoListingId } from "@/lib/mock/explore-listings";
import type { ListingWithFarmer } from "@/lib/types";
import { formatCurrency, formatRuntime, percent, truncate } from "@/lib/utils";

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
  const [type, setType] = React.useState<TypeFilterValue>("all");
  const [stage, setStage] = React.useState("open");

  const inStage = React.useMemo(
    () =>
      listings.filter((listing) => {
        if (stage === "open") return listing.status === "active";
        if (stage === "progress") return listing.status === "in_progress";
        return listing.status === "matured";
      }),
    [listings, stage]
  );

  const filtered = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    return applyTypeFilter(inStage, type).filter((listing) => {
      if (category !== "all" && listing.category !== category) return false;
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
  }, [inStage, query, category, type]);

  const hasFilters = query !== "" || category !== "all" || type !== "all";

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setType("all");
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
          value={stage}
          onChange={(event) => setStage(event.target.value)}
          aria-label="Filter by stage"
          className="sm:w-48"
        >
          <option value="open">Open to invest</option>
          <option value="progress">In progress</option>
          <option value="done">Matured</option>
        </Select>
        {hasFilters ? (
          <Button type="button" variant="ghost" onClick={resetFilters} className="sm:w-auto">
            <RotateCcw />
            Reset
          </Button>
        ) : null}
      </div>

      <TypeFilterChips value={type} onChange={setType} items={inStage} className="mt-4" />

      {filtered.length > 0 ? (
        <ul className="mt-8 divide-y divide-black/15 border-y border-black/15">
          {filtered.map((listing) => {
            const progress = percent(listing.amount_raised, listing.amount_requested);
            return (
              <li key={listing.id}>
                <Link
                  href={`/listings/${listing.id}`}
                  className="group grid gap-5 px-2 py-7 transition-colors hover:bg-white/35 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)] md:items-center md:gap-8"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-[11px]">
                        {listing.category}
                      </Badge>
                      <Badge
                        variant={listing.funding_model === "fixed_gain" ? "default" : "outline"}
                        className="gap-1 text-[11px]"
                      >
                        {listing.funding_model === "fixed_gain" ? <TrendingUp /> : <Sprout />}
                        {fundingLabel(listing.funding_model)}
                      </Badge>
                      {!isDemoListingId(listing.id) && isNewListing(listing.created_at) ? (
                        <Badge variant="success" className="text-[11px]">
                          New
                        </Badge>
                      ) : null}
                      {isDemoListingId(listing.id) ? (
                        <Badge variant="outline" className="text-[11px]">
                          Demo
                        </Badge>
                      ) : null}
                    </div>
                    <h2 className="mt-3 line-clamp-2 text-lg font-semibold leading-snug group-hover:underline">
                      {listing.title}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {truncate(listing.description, 180)}
                    </p>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                      <Avatar
                        name={listing.profiles?.full_name}
                        src={listing.profiles?.avatar_url}
                        className="size-5 text-[9px]"
                      />
                      <span className="truncate">{listing.profiles?.full_name ?? "Clover farmer"}</span>
                      {listing.profiles?.is_bot ? <BotBadge className="ml-0" /> : null}
                    </div>
                  </div>

                  <dl className="grid grid-cols-3 gap-4 text-sm md:grid-cols-1 md:gap-3">
                    <div>
                      <dt className="text-[11px] uppercase tracking-widest text-muted-foreground">Return</dt>
                      <dd className="mt-0.5 font-semibold">{returnLabel(listing)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-widest text-muted-foreground">
                        {listing.status === "active" ? "Closes" : "Runtime"}
                      </dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-semibold">
                        {isDemoListingId(listing.id) ? (
                          <>
                            <Clock3 className="size-3.5 text-muted-foreground" />
                            {listing.duration_months} months
                          </>
                        ) : listing.status === "active" ? (
                          <Countdown to={listing.funding_ends_at} closedLabel="Closing" />
                        ) : listing.status === "in_progress" ? (
                          <Countdown to={listing.matures_at} prefix="Matures in" closedLabel="Maturing" />
                        ) : (
                          <>
                            <Clock3 className="size-3.5 text-muted-foreground" />
                            {formatRuntime(listing.duration_minutes)}
                          </>
                        )}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] uppercase tracking-widest text-muted-foreground">Location</dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-semibold">
                        <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{locationOf(listing)}</span>
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-lg font-semibold tabular-nums">
                        {formatCurrency(listing.amount_raised, { compact: true })}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {progress}% of {formatCurrency(listing.amount_requested, { compact: true })}
                      </span>
                    </div>
                    <Progress value={progress} />
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                      View opportunity
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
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
