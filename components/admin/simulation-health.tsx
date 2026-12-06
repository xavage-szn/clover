import type { SupabaseClient } from "@supabase/supabase-js";
import { Activity, AlertTriangle, CheckCircle2, CircleOff } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";

function ago(iso: string | null | undefined) {
  if (!iso) return "never";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  return `${Math.round(seconds / 3600)} h ago`;
}

/** Shows at a glance whether the bots are running, and why not when they are idle. */
export async function SimulationHealth() {
  const db = createAdminClient() as unknown as SupabaseClient;
  const fiveMinutes = new Date(Date.now() - 5 * 60_000).toISOString();
  const [state, farmers, investors, raising, running, recentInvestments, lastError, windowRows] = await Promise.all([
    db.from("sim_state").select("enabled, last_tick_at").eq("id", 1).maybeSingle(),
    db.from("profiles").select("id", { count: "exact", head: true }).ilike("email", "farmer.bot%@demo.clover.app"),
    db.from("profiles").select("id", { count: "exact", head: true }).ilike("email", "investor.bot%@demo.clover.app"),
    db.from("listings").select("id", { count: "exact", head: true }).eq("status", "active"),
    db.from("listings").select("id", { count: "exact", head: true }).eq("status", "in_progress"),
    db.from("investments").select("id", { count: "exact", head: true }).gte("created_at", fiveMinutes),
    db.from("sim_log").select("detail, created_at").eq("kind", "error").order("id", { ascending: false }).limit(1).maybeSingle(),
    db.from("listings").select("id, funding_ends_at").eq("status", "active").lt("funding_ends_at", new Date(Date.now() - 60_000).toISOString()),
  ]);

  const s = (state.data ?? { enabled: true, last_tick_at: null }) as { enabled: boolean; last_tick_at: string | null };
  const sinceTick = s.last_tick_at ? (Date.now() - new Date(s.last_tick_at).getTime()) / 1000 : Number.POSITIVE_INFINITY;
  const level: "ok" | "slow" | "down" | "paused" = !s.enabled ? "paused" : sinceTick < 30 ? "ok" : sinceTick < 300 ? "slow" : "down";
  const error = lastError.data as { detail: string; created_at: string } | null;
  const overdue = (windowRows.data ?? []).length;

  const headline = {
    ok: "The bots are running",
    slow: "The bots are slow",
    down: "The bots are not running",
    paused: "The simulation is paused",
  }[level];
  const Icon = level === "ok" ? CheckCircle2 : level === "paused" ? CircleOff : AlertTriangle;
  const tone = level === "ok" ? "text-emerald-700" : level === "paused" ? "text-muted-foreground" : "text-destructive";

  const facts: [string, string][] = [
    ["Last tick", ago(s.last_tick_at)],
    ["Bot farmers", String(farmers.count ?? 0)],
    ["Bot investors", String(investors.count ?? 0)],
    ["Raising now", String(raising.count ?? 0)],
    ["Projects running", String(running.count ?? 0)],
    ["Investments, last 5 min", String(recentInvestments.count ?? 0)],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4" />
          Simulation health
        </CardTitle>
        <CardDescription className={cn("flex items-center gap-1.5 font-medium", tone)}>
          <Icon className="size-4" />
          {headline}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {level === "down" || level === "slow" ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm leading-relaxed">
            Nothing has ticked {s.last_tick_at ? `since ${ago(s.last_tick_at)}` : "yet"}. The market only moves while the server loop runs or someone has the app open.
            If you host on a serverless platform, point a scheduler at <code>/api/sim/tick</code> with your <code>CRON_SECRET</code>, and check that{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> is set on the host.
          </p>
        ) : null}
        {overdue > 0 ? (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
            {overdue} raise{overdue === 1 ? " is" : "s are"} past {overdue === 1 ? "its" : "their"} funding window and waiting to be closed. The next tick closes {overdue === 1 ? "it" : "them"}.
          </p>
        ) : null}
        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm leading-relaxed">
            <span className="font-medium">Last error ({ago(error.created_at)}):</span> {error.detail}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No errors recorded.</p>
        )}
      </CardContent>
    </Card>
  );
}
