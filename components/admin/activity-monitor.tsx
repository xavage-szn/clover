import type { SupabaseClient } from "@supabase/supabase-js";
import { Activity, AlertTriangle, DatabaseZap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LiveRefresh } from "@/components/simulation/live-refresh";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";

/** Every table the simulation needs. If the server cannot read one, the bots cannot work. */
const REQUIRED_TABLES = [
  "sim_state",
  "sim_log",
  "companies",
  "company_holdings",
  "company_trades",
  "company_prices",
  "company_events",
  "loans",
  "platform_events",
  "platform_settings",
  "pool_events",
  "withdrawals",
] as const;

type Db = SupabaseClient;

async function countOf(db: Db, table: string, filter?: (query: any) => any) {
  let query = db.from(table).select("id", { count: "exact", head: true });
  if (filter) query = filter(query);
  const { count, error } = await query;
  return error ? null : (count ?? 0);
}

const stamp = (iso: string) => new Date(iso).toLocaleTimeString("en-NG", { hour12: false });

/**
 * One place to see what the bots are doing: whether the server can reach the simulation tables,
 * how much of each kind of activity exists, and a live feed of the most recent events and errors.
 */
export async function ActivityMonitor() {
  const db = createAdminClient() as unknown as Db;

  // A table the server cannot read shows up here with the database's own message.
  const blocked: { table: string; reason: string }[] = [];
  await Promise.all(
    REQUIRED_TABLES.map(async (table) => {
      const { error } = await db.from(table).select("*").limit(1);
      if (error) blocked.push({ table, reason: error.message || "unavailable" });
    })
  );
  const denied = blocked.filter((item) => /permission denied/i.test(item.reason));

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const [
    companies,
    liveCompanies,
    verified,
    trades,
    loans,
    activeLoans,
    votes,
    investments,
    running,
    withdrawals,
    feed,
    errors,
  ] = await Promise.all([
    countOf(db, "companies"),
    countOf(db, "companies", (q) => q.eq("status", "live")),
    countOf(db, "companies", (q) => q.eq("verified", true)),
    countOf(db, "company_trades"),
    countOf(db, "loans"),
    countOf(db, "loans", (q) => q.in("status", ["active", "overdue"])),
    countOf(db, "disbursement_votes"),
    countOf(db, "investments", (q) => q.gte("created_at", hourAgo)),
    countOf(db, "listings", (q) => q.eq("status", "in_progress")),
    countOf(db, "withdrawals"),
    db.from("sim_log").select("id, kind, detail, created_at").order("id", { ascending: false }).limit(40),
    db.from("sim_log").select("id", { count: "exact", head: true }).eq("kind", "error").gte("created_at", hourAgo),
  ]);

  const show = (value: number | null) => (value === null ? "n/a" : value.toLocaleString("en-NG"));
  const facts: [string, number | null][] = [
    ["Companies", companies],
    ["Listed (live)", liveCompanies],
    ["Verified", verified],
    ["Share trades", trades],
    ["Loans", loans],
    ["Loans running", activeLoans],
    ["Votes cast", votes],
    ["Investments, last hour", investments],
    ["Projects running", running],
    ["Withdrawals", withdrawals],
  ];
  const events = (feed.data ?? []) as { id: number; kind: string; detail: string; created_at: string }[];

  return (
    <Card>
      <LiveRefresh pollSeconds={10} />
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4" />
          Activity monitor
        </CardTitle>
        <CardDescription>
          What the bots have done on the platform. This page refreshes itself every few seconds.
          {errors.count ? ` ${errors.count} error${errors.count === 1 ? "" : "s"} in the last hour.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {blocked.length > 0 ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm leading-relaxed">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <DatabaseZap className="size-4" />
              The server cannot reach {blocked.length} table{blocked.length === 1 ? "" : "s"}, so the bots cannot run properly
            </p>
            <p className="mt-2 text-muted-foreground">
              {denied.length > 0
                ? "The database is refusing access. Run the table grants in your Supabase SQL Editor (supabase/migrations/20260115000000_table_grants.sql). Companies, the log and the simulation settings cannot be used until you do."
                : "These tables are missing. Run the migrations in supabase/migrations in order."}
            </p>
            <ul className="mt-2 space-y-0.5 font-mono text-xs">
              {blocked.map((item) => (
                <li key={item.table}>
                  {item.table}: {item.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
          {facts.map(([label, value]) => (
            <div key={label} className="border-t border-black/10 pt-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{show(value)}</dd>
            </div>
          ))}
        </dl>

        <div>
          <h3 className="text-sm font-medium">Live feed</h3>
          {events.length > 0 ? (
            <ul className="mt-2 max-h-96 divide-y divide-black/10 overflow-y-auto border-y border-black/10 text-sm">
              {events.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                  <span className={cn("flex items-start gap-2", entry.kind === "error" && "text-destructive")}>
                    {entry.kind === "error" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> : null}
                    {entry.detail}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{stamp(entry.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {blocked.length > 0 ? "Nothing can be logged until the tables above are reachable." : "No events yet. They appear as soon as the bots act."}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
