import { StageBadge } from "@/components/listings/stage-badge";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Compass, Landmark, TrendingUp, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fundingLabel } from "@/lib/listing-meta";
import { holdingValue, profitLoss, signed } from "@/lib/simulation/valuation";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import type { InvestmentWithListing, Listing } from "@/lib/types";
import { cn, formatCurrency, formatDate, formatRuntime, percent, truncate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My investments",
};

export default async function InvestmentsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/signin?next=/investments");

  const supabase = createClient();
  const { data, error } = await supabase
    .from("investments")
    .select("*, listings(*)")
    .eq("investor_id", user.id)
    .order("created_at", { ascending: false });

  const investments = (error ? [] : ((data ?? []) as unknown as InvestmentWithListing[])).filter(
    (item) => item.status !== "cancelled"
  );
  const valueOf = (item: InvestmentWithListing) =>
    item.listings ? holdingValue(item.listings as unknown as Listing, item) : Number(item.amount ?? 0);
  const totalInvested = investments.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const totalValue = investments.reduce((sum, item) => sum + valueOf(item), 0);
  const totalDividends = investments.reduce((sum, item) => sum + Number(item.dividends_received ?? 0), 0);
  const overall = profitLoss(totalValue, totalInvested);
  const runningCount = investments.filter((item) => item.listings?.status === "in_progress").length;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Investor portfolio
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">My investments</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Watch what each investment is worth as projects earn, spend and pay out.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total invested" value={formatCurrency(totalInvested)} icon={Wallet} />
        <StatCard
          label="Current value"
          value={formatCurrency(totalValue)}
          hint={`${signed(overall.delta)} (${signed(overall.pct)}%)`}
          icon={TrendingUp}
        />
        <StatCard label="Dividends received" value={formatCurrency(totalDividends)} icon={Landmark} />
        <StatCard label="Projects running" value={String(runningCount)} icon={Landmark} />
      </div>

      <Card className="mt-6">
        <CardContent className="pt-6">
          {investments.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Invested</TableHead>
                  <TableHead>Value now</TableHead>
                  <TableHead>Dividends</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Invested on</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {investments.map((investment) => {
                  const listing = investment.listings;
                  const progress = listing
                    ? percent(listing.amount_raised, listing.amount_requested)
                    : 0;
                  const value = valueOf(investment);
                  const result = profitLoss(value, Number(investment.amount));
                  const left = listing?.matures_at ? new Date(listing.matures_at).getTime() - Date.now() : null;

                  return (
                    <TableRow key={investment.id}>
                      <TableCell className="max-w-[240px]">
                        {listing ? (
                          <Link
                            href={`/listings/${listing.id}`}
                            className="font-medium hover:underline"
                          >
                            {truncate(listing.title, 50)}
                          </Link>
                        ) : (
                          <span className="font-medium">Unavailable listing</span>
                        )}
                        {listing ? (
                          <p className="mt-1 text-xs text-muted-foreground">{listing.category}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="font-medium">
                        {formatCurrency(investment.amount)}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium tabular-nums">{formatCurrency(value)}</p>
                        <p
                          className={cn(
                            "mt-0.5 text-xs tabular-nums",
                            result.delta >= 0 ? "text-emerald-700" : "text-red-700"
                          )}
                        >
                          {signed(result.delta)} ({signed(result.pct)}%)
                        </p>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {listing?.funding_model === "shares" ? (
                          formatCurrency(investment.dividends_received)
                        ) : (
                          <span className="text-xs text-muted-foreground">None for this type</span>
                        )}
                      </TableCell>
                      <TableCell className="w-44">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {listing ? (
                            <Badge variant="secondary" className="whitespace-nowrap">
                              {fundingLabel(listing.funding_model, listing.company_id)}
                            </Badge>
                          ) : null}
                          {listing ? <StageBadge listing={listing} /> : null}
                        </div>
                        {listing?.status === "active" ? (
                          <div className="mt-2 flex items-center gap-2">
                            <Progress value={progress} className="w-20" />
                            <span className="text-xs text-muted-foreground">{progress}%</span>
                          </div>
                        ) : listing?.status === "in_progress" && left !== null ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {left > 0 ? `Matures in ${Math.max(1, Math.ceil(left / 60_000))} min` : "Maturing now"} · runs{" "}
                            {formatRuntime(listing.duration_minutes)}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDate(investment.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        {listing ? (
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/listings/${listing.id}`}>
                              View
                              <ArrowUpRight />
                            </Link>
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={Compass}
              title="No investments yet"
              description="Browse open opportunities and back the farms you believe in. Your positions will appear here."
              action={
                <Button asChild>
                  <Link href="/listings">
                    <Compass />
                    Explore opportunities
                  </Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
