import { StageBadge } from "@/components/listings/stage-badge";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Banknote, CircleDollarSign, Layers3, Plus } from "lucide-react";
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
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Listing, Profile } from "@/lib/types";
import { formatCurrency, formatDate, percent, truncate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My listings",
};

export default async function MyListingsPage() {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin?next=/my-listings");
  if (profile.role !== "farmer") redirect("/dashboard");

  const supabase = createClient();
  const { data, error } = await supabase
    .from("listings")
    .select("*")
    .eq("farmer_id", profile.id)
    .order("created_at", { ascending: false });

  const listings = error ? [] : ((data ?? []) as unknown as Listing[]);
  const totalRaised = listings.reduce((sum, item) => sum + Number(item.amount_raised ?? 0), 0);
  const activeCount = listings.filter((item) => item.status === "active").length;
  const fundedCount = listings.filter((item) => ["funded", "in_progress", "matured"].includes(item.status)).length;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Farmer workspace
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">My listings</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Track your opportunities, funding progress and approved payouts.
          </p>
        </div>
        <Button asChild>
          <Link href="/listings/new">
            <Plus />
            New opportunity
          </Link>
        </Button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total listings" value={String(listings.length)} icon={Layers3} />
        <StatCard label="Live opportunities" value={String(activeCount)} icon={Banknote} />
        <StatCard label="Fully funded" value={String(fundedCount)} icon={CircleDollarSign} />
        <StatCard label="Total raised" value={formatCurrency(totalRaised)} icon={Banknote} />
      </div>

      <Card className="mt-6">
        <CardContent className="pt-6">
          {listings.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Raised</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {listings.map((listing) => {
                  const progress = percent(listing.amount_raised, listing.amount_requested);
                  return (
                    <TableRow key={listing.id}>
                      <TableCell className="max-w-[280px]">
                        <Link
                          href={`/listings/${listing.id}`}
                          className="font-medium hover:underline"
                        >
                          {truncate(listing.title, 60)}
                        </Link>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {listing.category} · {listing.funding_model === "equity" ? "Equity" : "Fixed gain"}
                        </p>
                        {listing.status === "rejected" && listing.rejection_reason ? (
                          <p className="mt-1 text-xs text-destructive">
                            {truncate(listing.rejection_reason, 80)}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <StageBadge listing={listing} />
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{formatCurrency(listing.amount_raised)}</p>
                        <p className="text-xs text-muted-foreground">
                          of {formatCurrency(listing.amount_requested)}
                        </p>
                      </TableCell>
                      <TableCell className="w-40">
                        <div className="flex items-center gap-2">
                          <Progress value={progress} className="w-20" />
                          <span className="text-xs text-muted-foreground">{progress}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(listing.created_at)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-2">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/listings/${listing.id}`}>
                              View
                              <ArrowUpRight />
                            </Link>
                          </Button>
                          {listing.status === "funded" || listing.status === "in_progress" ? (
                            <Button asChild variant="outline" size="sm">
                              <Link href="/disbursements">Disbursements</Link>
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={Layers3}
              title="No listings yet"
              description="Create your first opportunity and invite investors to fund your farm."
              action={
                <Button asChild>
                  <Link href="/listings/new">
                    <Plus />
                    Create an opportunity
                  </Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>

      <p className="mt-4 text-xs text-muted-foreground">
        Need to move funds? Manage payouts from the disbursements page once an opportunity is
        funded.
      </p>
      {fundedCount > 0 ? (
        <Badge variant="secondary" className="mt-3">
          {fundedCount} {fundedCount === 1 ? "listing" : "listings"} ready for disbursement
        </Badge>
      ) : null}
    </div>
  );
}
