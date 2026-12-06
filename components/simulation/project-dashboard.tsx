import Link from "next/link";
import { ArrowRight, Coins, Gavel, Hourglass, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { Countdown } from "@/components/simulation/countdown";
import { ProfitForm } from "@/components/simulation/profit-form";
import { ValueChart } from "@/components/simulation/value-chart";
import type { DisbursementRequest, Investment, Listing, PoolEvent } from "@/lib/types";
import { fundingLabel } from "@/lib/listing-meta";
import { holdingValue, navPerUnit, poolHealth, profitLoss, runtimeProgress, signed, stakeOf } from "@/lib/simulation/valuation";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

export type RequestWithTally = DisbursementRequest & { approve: number; reject: number };

const EVENT_LABEL: Record<PoolEvent["kind"], string> = {
  raise: "Investment received",
  profit: "Profit added",
  dividend: "Dividends paid",
  disbursement: "Funds released",
  settlement: "Settled",
  refund: "Refunded",
};

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-lg border bg-white/80 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums">{value}</p>
      {sub ? (
        <p
          className={cn(
            "mt-0.5 text-xs tabular-nums",
            tone === "up" && "text-emerald-700",
            tone === "down" && "text-red-700",
            !tone && "text-muted-foreground"
          )}
        >
          {sub}
        </p>
      ) : null}
    </div>
  );
}

/** The live project view: pool value, share value, your position, history and funding proposals. */
export function ProjectDashboard({
  listing,
  events,
  holding,
  requests,
  eligibleVoters,
  isFarmer,
}: {
  listing: Listing;
  events: PoolEvent[];
  holding: Investment | null;
  requests: RequestWithTally[];
  eligibleVoters: number;
  isFarmer: boolean;
}) {
  const matured = listing.status === "matured";
  const isLoan = listing.funding_model === "fixed_gain";
  const isEquity = listing.funding_model === "equity";
  const health = poolHealth(listing);
  const nav = navPerUnit(listing);
  const navDelta = profitLoss(nav, Number(listing.share_price));
  const progress = Math.round(runtimeProgress(listing) * 100);
  const value = holding ? holdingValue(listing, holding) : 0;
  const mine = holding ? profitLoss(value, Number(holding.amount)) : null;
  const recent = [...events].reverse().slice(0, 8);

  return (
    <div className="space-y-6">
      <Card className="border-emerald-200 bg-emerald-50/60">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-full bg-emerald-600 text-white">
              <Hourglass className="size-5" />
            </div>
            <div>
              <p className="font-semibold">{matured ? "Project matured" : "Fully funded. Project in progress."}</p>
              <p className="text-sm text-muted-foreground">
                {matured
                  ? "Investors were paid out and the project is closed."
                  : "Investors now hold voting rights. The farmer asks for funds and investors vote, one vote each."}
              </p>
            </div>
          </div>
          {!matured ? <Countdown to={listing.matures_at} prefix="Matures in" closedLabel="Maturing now" className="text-sm font-medium" /> : null}
        </CardContent>
        {!matured ? (
          <CardContent className="pt-0">
            <Progress value={progress} className="h-2" />
          </CardContent>
        ) : null}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pool value" value={formatCurrency(listing.pool_value)} sub={`Raised ${formatCurrency(listing.amount_raised, { compact: true })}`} />
        {isLoan ? (
          <Stat label="Repayment at maturity" value={`${listing.fixed_gain_rate ?? 0}% gain`} sub="Fixed, on top of principal" />
        ) : isEquity ? (
          <Stat
            label="Pool health"
            value={`${(health * 100).toLocaleString("en-NG", { maximumFractionDigits: 0 })}%`}
            sub="Scales what investors are paid"
            tone={health >= 1 ? "up" : "down"}
          />
        ) : (
          <Stat
            label={listing.funding_model === "shares" ? "Value per share" : "Value per unit"}
            value={formatCurrency(nav)}
            sub={`${signed(navDelta.pct)}% vs ${formatCurrency(listing.share_price)} start`}
            tone={navDelta.delta >= 0 ? "up" : "down"}
          />
        )}
        <Stat
          label={holding ? "Your holding" : "Dividends paid"}
          value={holding ? formatCurrency(value) : formatCurrency(listing.dividends_paid)}
          sub={mine ? `${signed(mine.delta)} (${signed(mine.pct)}%)` : listing.funding_model === "shares" ? "Shares only" : "Not paid on this type"}
          tone={mine ? (mine.delta >= 0 ? "up" : "down") : undefined}
        />
        <Stat
          label={matured ? "Settled" : "Voting investors"}
          value={matured ? formatDateTime(listing.settled_at) : String(eligibleVoters)}
          sub={matured ? undefined : "One vote each"}
        />
      </div>

      {!isLoan && !isEquity ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {navDelta.delta >= 0 ? <TrendingUp className="size-4 text-emerald-700" /> : <TrendingDown className="size-4 text-red-700" />}
              Value over time
            </CardTitle>
            <CardDescription>
              Profit lifts the value of every {listing.funding_model === "shares" ? "share" : "unit"}. Approved spending lowers it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ValueChart events={events} basePrice={Number(listing.share_price)} />
          </CardContent>
        </Card>
      ) : null}

      {holding ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PiggyBank className="size-4" />
              Your position
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Invested</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(holding.amount)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{isLoan ? "Principal" : isEquity ? "Your stake" : "Shares"}</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {isLoan
                  ? formatCurrency(holding.amount)
                  : isEquity
                    ? `${stakeOf(listing, holding).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`
                    : Number(holding.units).toLocaleString("en-NG")}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{matured ? "Paid out" : "Current value"}</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(value)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Dividends received</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {listing.funding_model === "shares" ? formatCurrency(holding.dividends_received) : "None for this type"}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {isFarmer && !matured ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Coins className="size-4" />
              Farmer actions
            </CardTitle>
            <CardDescription>Ask investors for funds, or add profit your project has earned.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ProfitForm listingId={listing.id} pays={listing.funding_model === "shares" ? "dividends" : "value"} />
            <Button asChild variant="outline" className="bg-white">
              <Link href="/disbursements">
                Request funds
                <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gavel className="size-4" />
            Funding proposals
          </CardTitle>
          <CardDescription>A proposal passes when more than half of all investors approve it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No funding requests yet.</p>
          ) : (
            requests.slice(0, 6).map((request) => (
              <Link
                key={request.id}
                href={`/disbursements/${request.id}`}
                className="flex items-center justify-between gap-3 rounded-md border p-3 transition-colors hover:bg-secondary/40"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{request.purpose}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(request.amount)} · {request.approve} for, {request.reject} against of {eligibleVoters}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {request.status === "pending" ? <Countdown to={request.voting_ends_at} closedLabel="Counting" icon={false} className="text-xs text-muted-foreground" /> : null}
                  <StatusBadge status={request.status === "disbursed" ? "approved" : request.status} />
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pool activity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            recent.map((event) => (
              <div key={event.id} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{EVENT_LABEL[event.kind]}</p>
                  <p className="truncate text-xs text-muted-foreground">{formatDateTime(event.created_at)}{event.note ? ` · ${event.note}` : ""}</p>
                </div>
                <Badge
                  variant={event.kind === "disbursement" ? "destructive" : event.kind === "raise" || event.kind === "profit" ? "success" : "secondary"}
                  className="tabular-nums"
                >
                  {event.kind === "disbursement" ? "-" : event.kind === "dividend" ? "" : "+"}
                  {formatCurrency(event.amount, { compact: true })}
                </Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
