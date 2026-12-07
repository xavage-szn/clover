import { requireAdminPage } from "@/lib/admin/guard";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Bot, Gauge, Timer } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FloodForm, LimitsForm } from "@/components/admin/simulation-panels";
import { ActivityMonitor } from "@/components/admin/activity-monitor";
import { SimulationHealth } from "@/components/admin/simulation-health";
import { SimControls } from "@/components/simulation/sim-controls";
import { loadPlatformSettings } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminSimulationPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const [settings, stateResult, logResult, botsResult] = await Promise.all([
    loadPlatformSettings(admin),
    admin.from("sim_state").select("enabled, intensity, last_tick_at").eq("id", 1).maybeSingle(),
    admin.from("sim_log").select("id, kind, detail, created_at").order("id", { ascending: false }).limit(10),
    admin.from("profiles").select("role").ilike("email", "%@demo.clover.app"),
  ]);
  const state = (stateResult.data ?? { enabled: true, intensity: "normal", last_tick_at: null }) as {
    enabled: boolean;
    intensity: "low" | "normal" | "high";
    last_tick_at: string | null;
  };
  const log = (logResult.data ?? []) as { id: number; kind: string; detail: string; created_at: string }[];
  const bots = (botsResult.data ?? []) as { role: string }[];

  return (
    <div className="space-y-6">
      <SimulationHealth />
      <ActivityMonitor />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="size-4" />
            Market simulation
          </CardTitle>
          <CardDescription>
            {state.enabled ? "Bots are investing, voting and creating opportunities." : "Paused. Nothing moves until you resume it."}
            {state.last_tick_at ? ` Last tick ${new Date(state.last_tick_at).toLocaleTimeString("en-NG")}.` : ""} There are{" "}
            {bots.filter((bot) => bot.role === "farmer").length} bot farmers and{" "}
            {bots.filter((bot) => bot.role === "investor").length} bot investors.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SimControls enabled={state.enabled} intensity={state.intensity} />
          {log.length ? (
            <ul className="divide-y divide-black/10 border-y border-black/10 text-sm">
              {log.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                  <span className={entry.kind === "error" ? "text-destructive" : ""}>{entry.detail}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {new Date(entry.created_at).toLocaleTimeString("en-NG")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No simulated events yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="size-4" />
              Flood the platform
            </CardTitle>
            <CardDescription>
              Add a burst of demo investors, farmers and opportunities. The new investors start investing straight away.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FloodForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Timer className="size-4" />
              Project limits
            </CardTitle>
            <CardDescription>
              Every new project, whether a farmer or a bot lists it, must run within these limits. Open raises close and
              refund when their window ends.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LimitsForm settings={settings} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
