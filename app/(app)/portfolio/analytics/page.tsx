import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortfolioAnalytics } from "@/components/portfolio/portfolio-analytics";
import { loadPortfolio } from "@/lib/portfolio-data";
import { getProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Portfolio analytics" };

export default async function PortfolioAnalyticsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin");
  if (profile.role === "admin") redirect("/admin");

  const { isFarmer, listings, investments, offers, listingMap, available, escrow, negotiating, transactions } =
    await loadPortfolio(profile);

  const categoryTotals = new Map<string, number>();
  if (isFarmer) {
    for (const listing of listings) {
      categoryTotals.set(listing.category, (categoryTotals.get(listing.category) ?? 0) + Number(listing.amount_raised));
    }
  } else {
    for (const investment of investments) {
      const category = listingMap.get(investment.listing_id)?.category ?? "Other";
      categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + Number(investment.amount));
    }
  }

  const offerCounts = {
    pending: offers.filter((offer) => offer.status === "pending").length,
    countered: offers.filter((offer) => offer.status === "countered").length,
    accepted: offers.filter((offer) => offer.status === "accepted").length,
    rejected: offers.filter((offer) => offer.status === "rejected").length,
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-12.5rem-env(safe-area-inset-top))] w-full max-w-xl flex-col overflow-hidden lg:h-[calc(100dvh-8rem)]">
      <Link href="/portfolio" className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" />
        Portfolio
      </Link>
      <header className="mt-3 flex shrink-0 items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <Link href="/portfolio/transactions" className="text-sm font-medium text-emerald-700 hover:underline">
          All transactions
        </Link>
      </header>
      <div className="mt-4 flex min-h-0 flex-1 flex-col">
        <PortfolioAnalytics
          money={{ available, negotiating, held: Math.max(0, escrow - negotiating) }}
          breakdown={{
            title: isFarmer ? "Raised by category" : "Invested by category",
            caption: isFarmer ? "Across your opportunities" : "Where your capital is working",
            slices: [...categoryTotals.entries()].map(([label, value]) => ({ label, value })),
          }}
          offers={offerCounts}
        />
      </div>
    </div>
  );
}
