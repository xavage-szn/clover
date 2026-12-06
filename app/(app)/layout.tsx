import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, getProfile } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { PublicHeader } from "@/components/layout/public-header";
import { LiveRefresh } from "@/components/simulation/live-refresh";
import { SimulationDriver } from "@/components/simulation/simulation-driver";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile().catch(() => null);
  let balance = 0;
  if (profile) {
    const supabase = createClient() as unknown as SupabaseClient;
    const { data: wallet } = await supabase
      .from("wallets")
      .select("balance")
      .eq("user_id", profile.id)
      .maybeSingle();
    balance = Number((wallet as { balance?: number } | null)?.balance ?? 0);
  }

  if (!profile) {
    return (
      <div className="min-h-dvh bg-transparent">
        <PublicHeader />
        {children}
      </div>
    );
  }

  return (
    <AppShell profile={profile} balance={balance}>
      {children}
      <SimulationDriver />
      <LiveRefresh />
    </AppShell>
  );
}
