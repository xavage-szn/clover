import { requireAdminPage } from "@/lib/admin/guard";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BarChart3, CircleDollarSign, Coins, Scale, Sprout, Star, UsersRound, Vote } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { BarChart } from "@/components/admin/bar-chart";
import { averageRating } from "@/lib/admin/risk";
import { fundingLabel } from "@/lib/listing-meta";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

const RANGES = {
  "1h": { label: "Last hour", ms: 3_600_000, buckets: 12 },
  "6h": { label: "Last 6 hours", ms: 6 * 3_600_000, buckets: 12 },
  "24h": { label: "Last 24 hours", ms: 24 * 3_600_000, buckets: 24 },
  "7d": { label: "Last 7 days", ms: 7 * 86_400_000, buckets: 7 },
} as const;
type RangeKey = keyof typeof RANGES;

type Dated = { created_at: string };

function bucketize<T extends Dated>(rows: T[], start: number, size: number, count: number, value: (row: T) => number) {
  const totals = Array.from({ length: count }, () => 0);
  for (const row of rows) {
    const index = Math.floor((new Date(row.created_at).getTime() - start) / size);
    if (index >= 0 && index < count) totals[index] = (totals[index] ?? 0) + value(row);
  }
  return totals;
}

function bucketLabel(start: number, size: number, index: number, key: RangeKey) {
  const at = new Date(start + index * size);
  return key === "7d"
    ? at.toLocaleDateString("en-NG", { weekday: "short" })
    : at.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export default async function AdminAnalyticsPage({ searchParams }: { searchParams?: { range?: string } }) {
  await requireAdminPage();
  const key = (searchParams?.range && searchParams.range in RANGES ? searchParams.range : "24h") as RangeKey;
  const range = RANGES[key];
  const now = Date.now();
  const start = now - range.ms;
  const size = range.ms / range.buckets;
  const since = new Date(start).toISOString();

  const admin = createAdminClient() as unknown as SupabaseClient;
  const [profilesResult, listingsResult, investmentsResult, requestsResult, disputesResult, reviewsResult, eventsResult] =
    await Promise.all([
      admin.from("profiles").select("role, email, created_at, suspended_at"),
      admin.from("listings").select("status, funding_model, amount_requested, amount_raised, pool_value, dividends_paid, created_at"),
      admin.from("investments").select("amount, created_at, status"),
      admin.from("disbursement_requests").select("status, amount"),
      admin.from("disputes").select("status"),
      admin.from("reviews").select("rating, reviewer_role"),
      admin.from("platform_events").select("created_at").gte("created_at", since).limit(5000),
    ]);

  const profiles = (profilesResult.data ?? []) as { role: string; email: string; created_at: string; suspended_at: string | null }[];
  const listings = (listingsResult.data ?? []) as {
    status: string;
    funding_model: "shares" | "equity" | "fixed_gain";
    amount_requested: number;
    amount_raised: number;
    pool_value: number;
    dividends_paid: number;
    created_at: string;
  }[];
  const investments = ((investmentsResult.data ?? []) as { amount: number; created_at: string; status: string }[]).filter(
    (item) => item.status !== "cancelled"
  );
  const requests = (requestsResult.data ?? []) as { status: string; amount: number }[];
  const disputes = (disputesResult.data ?? []) as { status: string }[];
  const reviews = (reviewsResult.data ?? []) as { rating: number; reviewer_role: string }[];
  const events = (eventsResult.data ?? []) as Dated[];

  const bots = profiles.filter((profile) => profile.email.toLowerCase().endsWith("@demo.clover.app")).length;
  const totalInvested = investments.reduce((sum, item) => sum + Number(item.amount), 0);
  const livePool = listings.filter((item) => item.status === "in_progress").reduce((sum, item) => sum + Number(item.pool_value), 0);
  const dividends = listings.reduce((sum, item) => sum + Number(item.dividends_paid), 0);
  const decided = requests.filter((item) => item.status !== "pending");
  const approvedRequests = decided.filter((item) => item.status === "disbursed" || item.status === "approved");
  const released = approvedRequests.reduce((sum, item) => sum + Number(item.amount), 0);
  const approvalRate = decided.length ? Math.round((approvedRequests.length / decided.length) * 100) : null;
  const average = averageRating(reviews.map((review) => review.rating));
  const openDisputes = disputes.filter((item) => item.status === "open" || item.status === "under_review").length;

  const volumeSeries = bucketize(
    investments.filter((item) => new Date(item.created_at).getTime() >= start),
    start,
    size,
    range.buckets,
    (row) => Number(row.amount)
  );
  const signupSeries = bucketize(
    profiles.filter((item) => new Date(item.created_at).getTime() >= start),
    start,
    size,
    range.buckets,
    () => 1
  );
  const eventSeries = bucketize(events, start, size, range.buckets, () => 1);
  const labels = Array.from({ length: range.buckets }, (_, index) => bucketLabel(start, size, index, key));
  const toPoints = (series: number[]) => series.map((value, index) => ({ label: index % 2 === 0 || range.buckets <= 12 ? (labels[index] ?? "") : "", value }));

  const statusCounts = new Map<string, number>();
  for (const listing of listings) statusCounts.set(listing.status, (statusCounts.get(listing.status) ?? 0) + 1);
  const statusOrder = ["pending_review", "active", "in_progress", "matured", "closed", "rejected"];
  const typeRaised = new Map<string, number>();
  for (const listing of listings) typeRaised.set(listing.funding_model, (typeRaised.get(listing.funding_model) ?? 0) + Number(listing.amount_raised));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BarChart3 className="size-4" /> Metrics and analytics
          </h2>
          <p className="text-sm text-muted-foreground">How the platform is doing right now and over time.</p>
        </div>
        <div className="flex gap-1.5">
          {(Object.keys(RANGES) as RangeKey[]).map((option) => (
            <Link
              key={option}
              href={`/admin/analytics?range=${option}`}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                option === key ? "border-emerald-700 bg-emerald-700 text-white" : "border-black/10 bg-white/80 hover:bg-white"
              )}
            >
              {RANGES[option].label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Users" value={String(profiles.length)} hint={`${bots} bots · ${profiles.filter((p) => p.suspended_at).length} suspended`} icon={UsersRound} />
        <StatCard label="Total invested" value={formatCurrency(totalInvested, { compact: true })} hint={`${investments.length} investments`} icon={CircleDollarSign} />
        <StatCard label="Live pool value" value={formatCurrency(livePool, { compact: true })} hint="Across running projects" icon={Sprout} />
        <StatCard label="Dividends paid" value={formatCurrency(dividends, { compact: true })} hint="To shareholders" icon={Coins} />
        <StatCard label="Funds released" value={formatCurrency(released, { compact: true })} hint={approvalRate === null ? "No votes closed yet" : `${approvalRate}% of requests approved`} icon={Vote} />
        <StatCard label="Review score" value={average === null ? "—" : `${average.toFixed(1)} / 5`} hint={`${reviews.length} reviews`} icon={Star} />
        <StatCard label="Open disputes" value={String(openDisputes)} hint={`${disputes.length} in total`} icon={Scale} />
        <StatCard label="Projects" value={String(listings.length)} hint={`${statusCounts.get("active") ?? 0} raising · ${statusCounts.get("in_progress") ?? 0} running`} icon={Sprout} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Investment volume</CardTitle>
            <CardDescription>{range.label}, total amount invested per interval</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={toPoints(volumeSeries)} format={(value) => formatCurrency(value, { compact: true })} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Platform events</CardTitle>
            <CardDescription>{range.label}, everything recorded per interval</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={toPoints(eventSeries)} barClassName="bg-sky-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New users</CardTitle>
            <CardDescription>{range.label}, signups per interval</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={toPoints(signupSeries)} barClassName="bg-amber-500" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Projects by status</CardTitle>
            <CardDescription>Where every project is in its life</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              data={statusOrder.map((status) => ({ label: status.replace("_", " "), value: statusCounts.get(status) ?? 0 }))}
              barClassName="bg-violet-600"
            />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Money raised by funding type</CardTitle>
            <CardDescription>Shares, equity and loans compared</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              data={(["shares", "equity", "fixed_gain"] as const).map((model) => ({
                label: fundingLabel(model),
                value: typeRaised.get(model) ?? 0,
              }))}
              format={(value) => formatCurrency(value, { compact: true })}
              barClassName="bg-emerald-600"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
