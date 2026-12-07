import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Countdown } from "@/components/simulation/countdown";
import { SubpageShell } from "@/components/listings/subpage-shell";
import { ProjectDashboard } from "@/components/simulation/project-dashboard";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { loadInvestors, loadListing, loadRunningData } from "@/lib/listing-data";
import { isRunning } from "@/lib/listing-meta";
import { getSessionUser } from "@/lib/supabase/server";
import type { Investment } from "@/lib/types";
import { formatCurrency, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing) notFound();
  const user = await getSessionUser();
  const [investors, running] = await Promise.all([loadInvestors(listing.id), loadRunningData(listing)]);

  // Settlement pays investors in the order they came in.
  const inOrder = [...investors].filter((row) => row.status !== "cancelled").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const myIndex = user ? inOrder.findIndex((row) => row.investor_id === user.id) : -1;
  const queue = myIndex >= 0 ? { position: myIndex + 1, total: inOrder.length } : null;

  const holding = (user ? investors.find((row) => row.investor_id === user.id) ?? null : null) as unknown as Investment | null;
  const progress = percent(listing.amount_raised, listing.amount_requested);
  const stakeOffered = Number(listing.equity_offered ?? 0);
  const stakeSold = Number(listing.stake_sold ?? 0);
  const stakeLeft = Math.max(0, stakeOffered - stakeSold);
  const isEquity = listing.funding_model === "equity" && stakeOffered > 0;

  return (
    <SubpageShell
      listingId={listing.id}
      projectTitle={listing.title}
      title="Analytics"
      description="How the raise is going, and how the project's money is moving."
    >
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Funding progress</span>
            <span className="text-muted-foreground">
              {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)}
            </span>
          </div>
          <Progress value={progress} className="mt-3 h-2.5" />
          {listing.status === "active" && listing.funding_ends_at ? (
            <p className="mt-2 text-xs font-medium text-emerald-700">
              <Countdown to={listing.funding_ends_at} prefix="Funding window closes in" closedLabel="Window closing" />
            </p>
          ) : null}
          {listing.status === "in_progress" && Number(listing.amount_raised) < Number(listing.amount_requested) ? (
            <p className="mt-2 text-xs text-muted-foreground">
              The funding window closed with {formatCurrency(listing.amount_raised)} raised, so the project started with what was funded.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {isEquity ? (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Stake sold</span>
              <span className="text-muted-foreground">
                {stakeSold.toLocaleString("en-NG", { maximumFractionDigits: 2 })}% of {stakeOffered}% on offer
              </span>
            </div>
            <Progress value={percent(stakeSold, stakeOffered)} className="mt-3 h-2.5" />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {stakeLeft > 0.0005
                ? `${stakeLeft.toLocaleString("en-NG", { maximumFractionDigits: 2 })}% is still for sale. `
                : "All of the stake is sold. "}
              At completion each investor receives their money back plus their stake percentage of it. For example, ₦50,000 for a 30% stake pays ₦65,000.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {isRunning(listing.status) ? (
        <ProjectDashboard
          listing={listing}
          events={running.events}
          holding={holding}
          requests={running.requests}
          eligibleVoters={investors.length}
          isFarmer={user?.id === listing.farmer_id}
          queue={queue}
        />
      ) : (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            Pool value, profit, dividends and voting appear here once the funding window closes and the project starts.
          </CardContent>
        </Card>
      )}
    </SubpageShell>
  );
}
