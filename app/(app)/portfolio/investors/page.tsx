import { StageBadge } from "@/components/listings/stage-badge";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Sprout, TrendingUp } from "lucide-react";
import { PortfolioSubpage } from "@/components/portfolio/portfolio-subpage";
import { BotBadge } from "@/components/offers/bot-watcher";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadInvestors } from "@/lib/listing-data";
import { loadPortfolio } from "@/lib/portfolio-data";
import { holdingValue, profitLoss, signed } from "@/lib/simulation/valuation";
import { getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDate, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Investors" };

export default async function PortfolioInvestorsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin");
  if (profile.role === "admin") redirect("/admin");

  const { isFarmer, listings, investments, listingMap } = await loadPortfolio(profile);

  if (isFarmer) {
    const withInvestors = await Promise.all(
      listings.map(async (listing) => ({ listing, investors: await loadInvestors(listing.id) }))
    );
    return (
      <PortfolioSubpage title="Investors" description="Everyone backing your opportunities, and how much each put in.">
        {withInvestors.length === 0 ? (
          <EmptyState
            icon={Sprout}
            title="No opportunities yet"
            description="Post your first opportunity to start receiving investors."
          />
        ) : (
          withInvestors.map(({ listing, investors }) => (
            <section key={listing.id} className="space-y-3">
              <Link href={`/listings/${listing.id}`} className="group block">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate font-semibold group-hover:underline">{listing.title}</p>
                  <StageBadge listing={listing} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)} raised
                </p>
                <Progress
                  value={percent(Number(listing.amount_raised), Number(listing.amount_requested))}
                  className="mt-2 max-w-sm"
                />
              </Link>
              {investors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No investors yet.</p>
              ) : (
                <ul className="divide-y divide-black/10 border-y border-black/10">
                  {investors.map((investor) => {
                    const name = investor.profiles?.full_name ?? "Investor";
                    return (
                      <li key={investor.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={name} className="size-9" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {name}
                              {investor.is_bot ? <BotBadge /> : null}
                            </p>
                            <p className="text-xs text-muted-foreground">{formatDate(investor.created_at)}</p>
                          </div>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(investor.amount)}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))
        )}
      </PortfolioSubpage>
    );
  }

  return (
    <PortfolioSubpage title="Your investments" description="The opportunities you funded and what they are worth now.">
      {investments.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No investments yet"
          description="Browse Explore and send an offer with your own terms."
        />
      ) : (
        <ul className="divide-y divide-black/10 border-y border-black/10">
          {investments.map((investment) => {
            const listing = listingMap.get(investment.listing_id);
            const nowValue = listing ? holdingValue(listing, investment) : Number(investment.amount);
            const result = profitLoss(nowValue, Number(investment.amount));
            return (
              <li key={investment.id}>
                <Link
                  href={`/listings/${investment.listing_id}`}
                  className="group flex flex-wrap items-center justify-between gap-4 py-5 transition-colors hover:bg-white/30"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium group-hover:underline">{listing?.title ?? "Opportunity"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatCurrency(investment.amount)} invested on {formatDate(investment.created_at)} · worth{" "}
                      <span className={result.delta >= 0 ? "text-emerald-700" : "text-red-700"}>
                        {formatCurrency(nowValue)} ({signed(result.pct)}%)
                      </span>
                    </p>
                    {listing ? (
                      <Progress
                        value={percent(Number(listing.amount_raised), Number(listing.amount_requested))}
                        className="mt-3 max-w-sm"
                      />
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="secondary">{listing?.category ?? "Agro"}</Badge>
                    <StatusBadge status={investment.status} />
                    <ArrowUpRight className="size-4 text-muted-foreground" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PortfolioSubpage>
  );
}
