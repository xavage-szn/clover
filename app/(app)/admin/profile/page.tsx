import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ArrowUpRight, Send } from "lucide-react";
import { requireAdminPage } from "@/lib/admin/guard";
import { FEE_STREAMS, loadPlatformOverview } from "@/lib/admin/revenue";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The admin's own profile: the wallet fees land in, the money held on the platform, and revenue by stream. */
export default async function AdminProfilePage() {
  const admin = await requireAdminPage();
  const db = createAdminClient() as unknown as SupabaseClient;
  const [overview, recent] = await Promise.all([
    loadPlatformOverview(),
    db.from("platform_fees").select("id, kind, amount, units, note, created_at").order("created_at", { ascending: false }).limit(30),
  ]);
  const fees = (recent.data ?? []) as { id: string; kind: string; amount: number; units: number | null; note: string | null; created_at: string }[];

  const moneyStreams = FEE_STREAMS.filter((stream) => stream.kind !== "shares");
  const revenueTotal = moneyStreams.reduce((sum, stream) => sum + overview.revenue[stream.kind].total, 0);
  const revenueDay = moneyStreams.reduce((sum, stream) => sum + overview.revenue[stream.kind].day, 0);
  const biggest = Math.max(1, ...FEE_STREAMS.map((stream) => overview.revenue[stream.kind].total));
  const held = [
    { label: "Locked in escrow", note: "Everything wallets hold in escrow, including funds in running projects", value: overview.escrowTotal },
    { label: "Raising now", note: "Funds invested in projects that are still open", value: overview.raisingTotal },
    { label: "In running projects", note: "Pool value of projects that have started", value: overview.poolsTotal },
    { label: "Loans outstanding", note: "Principal lent and not yet repaid", value: overview.loansOutstanding },
    { label: "Available in wallets", note: "What users could withdraw today", value: overview.availableTotal },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl pb-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Admin profile</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{admin.full_name}</h1>

      {!overview.ready ? (
        <p className="mt-4 border-l-2 border-destructive pl-4 text-sm leading-relaxed text-muted-foreground">
          The fee tables are not in your database yet. Run supabase/migrations/20260116000000_platform_fees.sql in the Supabase SQL Editor, then refresh.
        </p>
      ) : null}

      <section className="mt-6 border-y border-black/10 py-6">
        <p className="text-xs text-muted-foreground">Your wallet, where every fee is paid</p>
        <p className="font-display mt-1 text-4xl font-semibold tabular-nums">{formatCurrency(overview.treasuryBalance)}</p>
        <Link href="/admin/send-funds" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:underline">
          <Send className="size-4" />
          Send funds to someone
        </Link>
      </section>

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Value locked</h2>
      <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
        {held.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="truncate text-xs text-muted-foreground">{item.note}</p>
            </div>
            <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(item.value)}</p>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Revenue</h2>
      <dl className="mt-1 grid grid-cols-2 border-b border-black/10">
        <div className="py-4">
          <dt className="text-xs text-muted-foreground">All time</dt>
          <dd className="font-display mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(revenueTotal)}</dd>
        </div>
        <div className="border-l border-black/10 py-4 pl-4">
          <dt className="text-xs text-muted-foreground">Last 24 hours</dt>
          <dd className="font-display mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(revenueDay)}</dd>
        </div>
      </dl>
      <ul className="divide-y divide-black/10 border-b border-black/10">
        {FEE_STREAMS.map((stream) => {
          const row = overview.revenue[stream.kind];
          const isShares = stream.kind === "shares";
          return (
            <li key={stream.kind} className="py-3.5">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium">
                  {stream.label} <span className="font-normal text-muted-foreground">{overview.rates[stream.kind]}%</span>
                </p>
                <p className="font-semibold tabular-nums">
                  {isShares ? `${row.units.toLocaleString("en-NG")} shares` : formatCurrency(row.total)}
                </p>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-black/5">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(2, (row.total / biggest) * 100)}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                <span>{stream.where}</span>
                <span className="tabular-nums">
                  {row.count} {row.count === 1 ? "fee" : "fees"}
                  {isShares ? ` · worth ${formatCurrency(row.total)}` : ""}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      <Link href="/admin/shares" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
        See the shares Clover holds
        <ArrowUpRight className="size-4" />
      </Link>

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Recent fees</h2>
      {fees.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No fees yet. They appear as soon as users deposit, invest, borrow or trade.</p>
      ) : (
        <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
          {fees.map((fee) => (
            <li key={fee.id} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate">{fee.note ?? fee.kind}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(fee.created_at)}</p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">
                {fee.kind === "shares" ? `${Number(fee.units ?? 0).toLocaleString("en-NG")} shares` : `+${formatCurrency(Number(fee.amount))}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
