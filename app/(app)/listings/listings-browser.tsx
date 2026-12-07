"use client";

import { VerifiedBadge } from "@/components/ui/verified-badge";
import * as React from "react";
import Link from "next/link";
import {
  RotateCcw,
  Search,
  SearchX,
  Sprout,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { TypeFilterChips, applyTypeFilter, type TypeFilterValue } from "@/components/listings/type-filter";
import { LISTING_CATEGORIES } from "@/lib/constants";
import { returnLabel } from "@/lib/listing-meta";
import { BotBadge } from "@/components/offers/bot-watcher";
import type { ListingWithFarmer } from "@/lib/types";
import { formatCurrency, percent } from "@/lib/utils";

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
                  className="group block px-1 py-4 transition-colors hover:bg-white/35"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold leading-snug group-hover:underline">
                        {listing.title}
                        {listing.company_verified ? <VerifiedBadge className="ml-1.5" /> : null}
                      </h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{listing.category}</span>
                        <span aria-hidden>·</span>
                        <span className="font-medium text-foreground/80">{returnLabel(listing)}</span>
                        <span aria-hidden>·</span>
                        <span className="truncate">{listing.profiles?.full_name ?? "Clover farmer"}</span>
                        {listing.profiles?.is_bot ? <BotBadge className="ml-0" /> : null}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-muted-foreground">Ask</p>
                      <p className="text-base font-semibold tabular-nums">
                        {formatCurrency(listing.amount_requested, { compact: true })}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress value={progress} className="h-1.5 flex-1" />
                    <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">{progress}%</span>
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
