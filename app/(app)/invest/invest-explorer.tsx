"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Heart, Info, Search } from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { InvestmentCard, type MobileOpportunity } from "@/components/mobile/investment-card";
import { PillInput } from "@/components/mobile/pill-input";
import { useWishlist } from "@/lib/hooks/use-wishlist";
import { MOCK_OPPORTUNITIES } from "@/lib/mock/opportunities";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  "All",
  "Crop Farming",
  "Poultry",
  "Aquaculture",
  "Horticulture",
  "Agro Processing",
  "Apiculture",
];

function DemoCard({
  opportunity,
  saved,
  onToggle,
}: {
  opportunity: MobileOpportunity;
  saved: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700/70">
        <Info className="size-3" /> Demo opportunity
      </div>
      <InvestmentCard opportunity={opportunity} saved={saved} onToggleWishlist={onToggle} />
    </div>
  );
}

function OpportunitySection({
  title,
  opportunities,
  isSaved,
  onToggle,
}: {
  title: string;
  opportunities: MobileOpportunity[];
  isSaved: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  if (opportunities.length === 0) return null;

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold tracking-tight text-foreground">{title}</h2>
        <span className="text-[11px] text-slate-400">
          {opportunities.length} {opportunities.length === 1 ? "opportunity" : "opportunities"}
        </span>
      </div>
      <div className="mt-3 space-y-4">
        {opportunities.map((opportunity) => (
          <DemoCard
            key={opportunity.id}
            opportunity={opportunity}
            saved={isSaved(opportunity.id)}
            onToggle={onToggle}
          />
        ))}
      </div>
    </section>
  );
}

export function InvestExplorer() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const { isSaved, toggle } = useWishlist();

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    return MOCK_OPPORTUNITIES.filter((opportunity) => {
      const matchesCategory = category === "All" || opportunity.category === category;
      const matchesQuery =
        !term ||
        [opportunity.name, opportunity.category, opportunity.location, opportunity.description].some(
          (field) => field.toLowerCase().includes(term)
        );
      return matchesCategory && matchesQuery;
    });
  }, [query, category]);

  const featured = results.slice(0, 2);
  const recent = [...results].reverse().slice(0, 2);
  const popular = [...results]
    .sort((a, b) => b.raised / b.target - a.raised / a.target)
    .slice(0, 2);

  return (
    <div className="animate-page pb-28">
      <header className="flex items-center justify-between gap-3 pt-1">
        <CloverLogo height={32} />
        <Link
          href="/wishlist"
          aria-label="Wishlist"
          className="rounded-full p-2 text-foreground transition-colors hover:bg-white/60"
        >
          <Heart className="size-5" strokeWidth={1.8} />
        </Link>
      </header>

      <div className="mt-7">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground">Invest</h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          Browse agro projects and find one you believe in.
        </p>
        <span className="mt-3 inline-flex rounded-full bg-mint px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
          Demo opportunities · illustrative figures
        </span>
      </div>

      <div className="mt-6">
        <PillInput
          icon={Search}
          placeholder="Search farms, sectors, locations"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search opportunities"
        />
      </div>

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by category">
        {CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
              category === item
                ? "border-emerald-600 bg-emerald-600 text-white shadow-[0_6px_16px_rgba(16,124,65,0.22)]"
                : "border-black/10 bg-white/70 text-slate-600"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {results.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-black/5 bg-white/75 p-8 text-center shadow-[0_10px_30px_rgba(16,80,48,0.06)]">
          <Search className="mx-auto size-6 text-slate-300" strokeWidth={1.6} />
          <p className="mt-3 text-sm font-semibold text-foreground">No opportunities found</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Try another search term or pick a different category.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
            className="mt-5 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <OpportunitySection
            title="Featured Opportunities"
            opportunities={featured}
            isSaved={isSaved}
            onToggle={toggle}
          />
          <OpportunitySection
            title="Recently Added"
            opportunities={recent}
            isSaved={isSaved}
            onToggle={toggle}
          />
          <OpportunitySection
            title="Popular Opportunities"
            opportunities={popular}
            isSaved={isSaved}
            onToggle={toggle}
          />
        </>
      )}
    </div>
  );
}
