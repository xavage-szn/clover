"use client";

import Link from "next/link";
import { Heart, MapPin } from "lucide-react";
import { InvestmentProgressBar } from "@/components/mobile/investment-progress-bar";
import { Countdown } from "@/components/simulation/countdown";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { formatCurrency } from "@/lib/utils";

export type MobileOpportunity = {
  id: string;
  name: string;
  category: string;
  location: string;
  description: string;
  image: string;
  target: number;
  raised: number;
  ownership: string;
  minimum: number;
  duration: string;
  status?: string;
  /** Live opportunities open their real page instead of the illustrative demo page. */
  href?: string;
  badge?: string;
  /** Offered by a verified company. */
  verified?: boolean;
  /** When the funding window closes. Shown as a live countdown on open raises. */
  windowEnds?: string | null;
};

export function InvestmentCard({
  opportunity,
  saved = false,
  onToggleWishlist,
}: {
  opportunity: MobileOpportunity;
  saved?: boolean;
  onToggleWishlist?: (id: string) => void;
}) {
  const progress = Math.round((opportunity.raised / opportunity.target) * 100) || 0;

  return (
    <article className="rounded-3xl border border-black/5 bg-white/85 p-4 shadow-[0_10px_30px_rgba(16,80,48,0.08)]">
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={opportunity.image}
          alt={opportunity.name}
          className="size-20 shrink-0 rounded-2xl object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-[15px] font-bold leading-snug text-foreground">
              {opportunity.name}
              {opportunity.verified ? <VerifiedBadge className="ml-1" /> : null}
            </h3>
            <button
              type="button"
              onClick={() => onToggleWishlist?.(opportunity.id)}
              className="shrink-0 rounded-full p-1.5 hover:bg-mint"
              aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
            >
              <Heart className={`size-4 ${saved ? "fill-emerald-600 text-emerald-600" : "text-slate-400"}`} />
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {opportunity.category}
            {opportunity.badge ? (
              <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                {opportunity.badge}
              </span>
            ) : null}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="size-3" /> {opportunity.location}
          </p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500">{opportunity.description}</p>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-xs text-slate-400">Target</p>
          <p className="text-xs font-semibold">{formatCurrency(opportunity.target, { compact: true })}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Raised</p>
          <p className="text-xs font-semibold">{formatCurrency(opportunity.raised, { compact: true })}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Min. invest</p>
          <p className="text-xs font-semibold">{formatCurrency(opportunity.minimum, { compact: true })}</p>
        </div>
      </div>

      <div className="mt-3">
        <InvestmentProgressBar value={progress} />
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
        <span>{opportunity.ownership}</span>
        <span>{opportunity.duration}</span>
      </div>
      {opportunity.windowEnds ? (
        <p className="mt-2 text-[11px] font-medium text-emerald-700">
          <Countdown to={opportunity.windowEnds} prefix="Window closes in" closedLabel="Window closed" />
        </p>
      ) : null}

      <div className="mt-4 flex gap-2">
        <Link
          href={opportunity.href ?? `/listings/${opportunity.id}`}
          className="flex h-10 flex-1 items-center justify-center rounded-full border border-brand/20 text-xs font-semibold text-brand"
        >
          View details
        </Link>
        <Link
          href={`/listings/${opportunity.id}`}
          className="flex h-10 flex-1 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white shadow-sm"
        >
          Invest
        </Link>
      </div>
    </article>
  );
}
