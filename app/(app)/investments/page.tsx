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
import { createClient, getSessionUser } from "@/lib/supabase/server";
import type { InvestmentWithListing } from "@/lib/types";
import { formatCurrency, formatDate, percent, truncate } from "@/lib/utils";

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

  const investments = error ? [] : ((data ?? []) as unknown as InvestmentWithListing[]);
  const totalInvested = investments.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const activeCount = investments.filter((item) => item.status === "active").length;
  const fundedCount = investments.filter((item) => item.listings?.status === "funded").length;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Investor portfolio
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">My investments</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Follow the farms you back and see how close each opportunity is to its funding goal.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total invested" value={formatCurrency(totalInvested)} icon={Wallet} />
        <StatCard label="Investments" value={String(investments.length)} icon={Landmark} />
        <StatCard label="Active positions" value={String(activeCount)} icon={TrendingUp} />
        <StatCard label="Fully funded" value={String(fundedCount)} icon={Landmark} />
      </div>

      <Card className="mt-6">
        <CardContent className="pt-6">
          {investments.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Invested</TableHead>
                  <TableHead>Listing progress</TableHead>
                  <TableHead>Expected return</TableHead>
                  <TableHead>Status</TableHead>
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
                  const rate =
                    listing?.funding_model === "equity"
                      ? listing.equity_offered
                      : listing?.fixed_gain_rate;
                  const expectedReturn = !listing
                    ? "—"
                    : listing.funding_model === "equity"
                      ? rate
                        ? `${rate}% equity`
                        : "Equity stake"
                      : rate
                        ? `${formatCurrency(Number(investment.amount) * (Number(rate) / 100))} (${rate}%)`
                        : "Fixed gain";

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
                      <TableCell className="w-44">
                        <div className="flex items-center gap-2">
                          <Progress value={progress} className="w-20" />
                          <span className="text-xs text-muted-foreground">{progress}%</span>
                        </div>
                        {listing ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {formatCurrency(listing.amount_raised, { compact: true })} of{" "}
                            {formatCurrency(listing.amount_requested, { compact: true })}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="whitespace-nowrap">
                          {expectedReturn}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={investment.status} />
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
