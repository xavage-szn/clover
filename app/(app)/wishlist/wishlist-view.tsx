"use client";

import Link from "next/link";
import { Heart, X } from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { InvestmentCard } from "@/components/mobile/investment-card";
import { useWishlist } from "@/lib/hooks/use-wishlist";
import { toOpportunity } from "@/lib/listing-card";
import type { Listing } from "@/lib/types";

export function WishlistView({ listings }: { listings: Listing[] }) {
  const { ids, hydrated, isSaved, toggle, remove } = useWishlist();
  const saved = listings.filter((listing) => ids.includes(listing.id)).map(toOpportunity);

  return (
    <div className="animate-page pb-28">
      <header className="flex items-center justify-between gap-3 pt-1">
        <CloverLogo height={32} />
        <Link
          href="/invest"
          aria-label="Explore opportunities"
          className="rounded-full p-2 text-foreground transition-colors hover:bg-white/60"
        >
          <Heart className="size-5" strokeWidth={1.8} />
        </Link>
      </header>

      <div className="mt-7">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground">
          Wishlist
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          Keep the opportunities you want to revisit.
        </p>
      </div>

      {!hydrated ? (
        <div className="mt-8 space-y-3" aria-hidden="true">
          <div className="h-56 animate-pulse rounded-3xl bg-white/60" />
          <div className="h-56 animate-pulse rounded-3xl bg-white/60" />
        </div>
      ) : saved.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-black/5 bg-white/75 p-8 text-center shadow-[0_10px_30px_rgba(16,80,48,0.06)]">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-mint text-brand">
            <Heart className="size-6" strokeWidth={1.7} />
          </span>
          <p className="mt-4 text-sm font-bold text-foreground">Nothing saved yet</p>
          <p className="mx-auto mt-2 max-w-[15rem] text-xs leading-relaxed text-slate-500">
            Tap the heart on an opportunity to keep it here for later.
          </p>
          <Link
            href="/invest"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-brand px-7 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(6,78,34,0.25)] transition-transform active:scale-95"
          >
            Explore opportunities
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {saved.length} {saved.length === 1 ? "opportunity" : "opportunities"} saved
            </p>
            <button
              type="button"
              onClick={() => saved.forEach((opportunity) => remove(opportunity.id))}
              className="text-[11px] font-semibold text-emerald-700"
            >
              Clear all
            </button>
          </div>
          <div className="mt-3 space-y-4">
            {saved.map((opportunity) => (
              <div key={opportunity.id}>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700/70">
                    {opportunity.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(opportunity.id)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-white/70 hover:text-foreground"
                    aria-label={`Remove ${opportunity.name} from wishlist`}
                  >
                    <X className="size-3" /> Remove
                  </button>
                </div>
                <InvestmentCard
                  opportunity={opportunity}
                  saved={isSaved(opportunity.id)}
                  onToggleWishlist={toggle}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
