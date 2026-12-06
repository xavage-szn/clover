import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import { SubpageShell } from "@/components/listings/subpage-shell";
import { BotBadge } from "@/components/offers/bot-watcher";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loadInvestors, loadListing } from "@/lib/listing-data";
import { formatCurrency, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Investors" };

export default async function InvestorsPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing) notFound();
  const investors = await loadInvestors(listing.id);
  const total = investors.reduce((sum, row) => sum + Number(row.amount), 0);
  const isEquity = listing.funding_model === "equity";

  return (
    <SubpageShell
      listingId={listing.id}
      projectTitle={listing.title}
      title="Investors"
      description={
        investors.length > 0
          ? `${investors.length} ${investors.length === 1 ? "investor has" : "investors have"} put in ${formatCurrency(total)}.`
          : "Nobody has invested yet."
      }
    >
      <Card className="bg-white/85 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            Who is backing this project
          </CardTitle>
          <CardDescription>Newest first. Amounts are what each investor put in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {investors.length === 0 ? (
            <p className="text-sm text-muted-foreground">Be the first to back this opportunity with an offer.</p>
          ) : (
            investors.map((investor) => {
              const name = investor.profiles?.full_name ?? "Investor";
              return (
                <div
                  key={investor.id}
                  className="flex items-center justify-between gap-3 border-b border-black/5 pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={name} className="size-9" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {name}
                        {investor.is_bot ? <BotBadge /> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(investor.created_at)}
                        {isEquity && investor.stake_pct !== null
                          ? ` · ${Number(investor.stake_pct).toLocaleString("en-NG", { maximumFractionDigits: 2 })}% stake`
                          : listing.funding_model === "shares" && Number(investor.units) > 0
                            ? ` · ${Number(investor.units).toLocaleString("en-NG")} shares`
                            : ""}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(investor.amount)}</p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </SubpageShell>
  );
}
