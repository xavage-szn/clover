import { requireAdminPage } from "@/lib/admin/guard";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GrowthCurve, type CurveSeries } from "@/components/admin/growth-curve";
import { MiniDonut } from "@/components/admin/mini-donut";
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
  const toPoints = (series: number[]) => series.map((value, index) => ({ label: labels[index] ?? "", value }));
  // Running totals start from what existed before the range, so a growth curve continues rather than restarting at zero.
  const cumulative = (series: number[], before: number) => {
    let sum = before;
    return series.map((value) => (sum += value));
  };
  const investedBefore = investments.filter((item) => new Date(item.created_at).getTime() < start).reduce((sum, item) => sum + Number(item.amount), 0);
  const usersBefore = profiles.filter((item) => new Date(item.created_at).getTime() < start).length;

  const statusCounts = new Map<string, number>();
  for (const listing of listings) statusCounts.set(listing.status, (statusCounts.get(listing.status) ?? 0) + 1);
  const statusOrder = ["pending_review", "active", "in_progress", "matured", "closed", "rejected"];
  const typeRaised = new Map<string, number>();
  for (const listing of listings) typeRaised.set(listing.funding_model, (typeRaised.get(listing.funding_model) ?? 0) + Number(listing.amount_raised));

  const metrics = [
    { label: "Users", value: String(profiles.length), hint: `${bots} bots` },
    { label: "Invested", value: formatCurrency(totalInvested, { compact: true }), hint: `${investments.length} deals` },
    { label: "Live pool", value: formatCurrency(livePool, { compact: true }), hint: "running" },
    { label: "Dividends", value: formatCurrency(dividends, { compact: true }), hint: "paid out" },
    { label: "Released", value: formatCurrency(released, { compact: true }), hint: approvalRate === null ? "no votes" : `${approvalRate}% approved` },
    { label: "Rating", value: average === null ? "—" : `${average.toFixed(1)}/5`, hint: `${reviews.length} reviews` },
    { label: "Disputes", value: String(openDisputes), hint: `${disputes.length} total` },
    { label: "Projects", value: String(listings.length), hint: `${statusCounts.get("active") ?? 0} raising` },
  ];

  const curves: CurveSeries[] = [
    { id: "total", label: "Total invested", caption: "Money invested on the platform so far", points: toPoints(cumulative(volumeSeries, investedBefore)), color: "#059669", money: true },
    { id: "volume", label: "Volume", caption: `${range.label}: money invested per interval`, points: toPoints(volumeSeries), color: "#0284c7", money: true },
    { id: "users", label: "Users", caption: "People on the platform so far", points: toPoints(cumulative(signupSeries, usersBefore)), color: "#d97706" },
    { id: "events", label: "Activity", caption: `${range.label}: everything recorded per interval`, points: toPoints(eventSeries), color: "#7c3aed" },
  ];

  const stageSlices = [
    { label: "Raising", value: statusCounts.get("active") ?? 0, color: "#059669" },
    { label: "Running", value: statusCounts.get("in_progress") ?? 0, color: "#0284c7" },
    { label: "Settled", value: statusCounts.get("matured") ?? 0, color: "#7c3aed" },
    { label: "In review", value: statusCounts.get("pending_review") ?? 0, color: "#d97706" },
    { label: "Closed", value: (statusCounts.get("closed") ?? 0) + (statusCounts.get("rejected") ?? 0), color: "#94a3b8" },
  ];
  const typeSlices = (["equity", "fixed_gain", "shares"] as const).map((model, index) => ({
    label: fundingLabel(model),
    value: typeRaised.get(model) ?? 0,
    color: ["#059669", "#0284c7", "#d97706"][index]!,
    display: formatCurrency(typeRaised.get(model) ?? 0, { compact: true }),
  }));
  const requestCounts = new Map<string, number>();
  for (const request of requests) requestCounts.set(request.status, (requestCounts.get(request.status) ?? 0) + 1);
  const requestSlices = [
    { label: "Paid out", value: (requestCounts.get("disbursed") ?? 0) + (requestCounts.get("approved") ?? 0), color: "#059669" },
    { label: "Voting", value: requestCounts.get("pending") ?? 0, color: "#0284c7" },
    { label: "Rejected", value: requestCounts.get("rejected") ?? 0, color: "#e11d48" },
  ];
  const sum = (items: { value: number }[]) => items.reduce((total, item) => total + item.value, 0);

  return (
    <div className="admin-fit flex flex-col">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <div className="flex gap-4 text-sm">
          {(Object.keys(RANGES) as RangeKey[]).map((option) => (
            <Link
              key={option}
              href={`/admin/analytics?range=${option}`}
              className={cn(
                "border-b-2 pb-0.5 font-medium transition-colors",
                option === key ? "border-emerald-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {option}
            </Link>
          ))}
        </div>
      </div>

      <dl className="mt-4 grid shrink-0 grid-cols-4 border-y border-black/10">
        {metrics.map((metric, index) => (
          <div key={metric.label} className={cn("min-w-0 px-1.5 py-2.5 sm:px-3", index % 4 !== 0 && "border-l border-black/10", index >= 4 && "border-t border-black/10")}>
            <dt className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:text-[10px]">{metric.label}</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-lg">{metric.value}</dd>
            <p className="truncate text-[9px] text-muted-foreground sm:text-[11px]">{metric.hint}</p>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid min-h-0 flex-1 gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <GrowthCurve series={curves} className="min-h-0" />
        <div className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-3 lg:flex lg:min-h-0 lg:flex-col lg:justify-between lg:gap-0 lg:border-l lg:border-black/10 lg:pl-8">
          <MiniDonut title="Projects by stage" slices={stageSlices} centerValue={String(sum(stageSlices))} centerLabel="projects" />
          <MiniDonut
            title="Raised by type"
            slices={typeSlices}
            centerValue={formatCurrency(sum(typeSlices), { compact: true })}
            centerLabel="raised"
          />
          <MiniDonut className="max-lg:hidden" title="Funding requests" slices={requestSlices} centerValue={String(sum(requestSlices))} centerLabel="requests" />
        </div>
      </div>
    </div>
  );
}
