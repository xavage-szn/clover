import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Banknote, Building2, ChevronRight, Scale, Sprout } from "lucide-react";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The whole overview fits one screen: the numbers, then what needs you. */
export default async function AdminOverviewPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;

  const [users, active, investments, openDisputes, pendingListings, queuedCompanies, approvedRequests, sim] = await Promise.all([
    admin.from("profiles").select("*", { count: "exact", head: true }),
    admin.from("listings").select("*", { count: "exact", head: true }).eq("status", "active"),
    admin.from("investments").select("amount").eq("status", "active"),
    admin.from("disputes").select("*", { count: "exact", head: true }).in("status", ["open", "under_review"]),
    admin.from("listings").select("*", { count: "exact", head: true }).eq("status", "pending_review"),
    admin.from("companies").select("*", { count: "exact", head: true }).eq("status", "queued"),
    admin.from("disbursement_requests").select("*", { count: "exact", head: true }).eq("status", "approved"),
    admin.from("sim_state").select("enabled, intensity, last_tick_at").eq("id", 1).maybeSingle(),
  ]);
  const invested = (investments.data ?? []).reduce((sum, item) => sum + Number(item.amount), 0);
  const simState = (sim.data ?? { enabled: true, intensity: "normal", last_tick_at: null }) as { enabled: boolean; intensity: string };

  const metrics = [
    { label: "Users", value: String(users.count ?? 0) },
    { label: "Open projects", value: String(active.count ?? 0) },
    { label: "Invested", value: formatCurrency(invested, { compact: true }) },
    { label: "Open disputes", value: String(openDisputes.count ?? 0) },
  ];

  const attention = [
    { href: "/admin/companies", label: "Companies waiting for approval", count: queuedCompanies.count ?? 0, icon: Building2 },
    { href: "/admin/listings", label: "Projects to review", count: pendingListings.count ?? 0, icon: Sprout },
    { href: "/admin/disputes", label: "Disputes to answer", count: openDisputes.count ?? 0, icon: Scale },
    { href: "/admin/payouts", label: "Funding requests to pay out", count: approvedRequests.count ?? 0, icon: Banknote },
  ];

  return (
    <div className="admin-fit flex flex-col">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>

      <dl className="mt-5 grid shrink-0 grid-cols-2 border-y border-black/10 sm:grid-cols-4">
        {metrics.map((metric, index) => (
          <div key={metric.label} className={`px-1 py-4 sm:px-4 ${index % 2 === 1 ? "border-l border-black/10" : ""} ${index > 1 ? "border-t border-black/10 sm:border-t-0" : ""} ${index > 0 ? "sm:border-l sm:border-black/10" : ""}`}>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{metric.label}</dt>
            <dd className="mt-1.5 truncate text-2xl font-semibold tabular-nums">{metric.value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-6 shrink-0 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Needs you</h2>
      <ul className="mt-1 min-h-0 divide-y divide-black/10 border-b border-black/10">
        {attention.map(({ href, label, count, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-4 py-4 transition-colors hover:bg-white/30">
              <Icon className="size-5 text-emerald-700" strokeWidth={1.8} />
              <span className="flex-1 text-sm font-medium">{label}</span>
              <span className={`min-w-6 text-right text-lg font-semibold tabular-nums ${count > 0 ? "text-emerald-700" : "text-muted-foreground"}`}>{count}</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>

      <Link href="/admin/simulation" className="mt-auto flex items-center justify-between gap-3 py-4 text-sm text-muted-foreground">
        <span>
          Market simulation is <span className={simState.enabled ? "font-semibold text-emerald-700" : "font-semibold text-foreground"}>{simState.enabled ? "running" : "paused"}</span>
          {simState.enabled ? ` at ${simState.intensity} intensity` : ""}
        </span>
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}
