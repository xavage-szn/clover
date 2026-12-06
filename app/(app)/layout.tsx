import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AdminFrame } from "@/components/admin/admin-frame";
import { createClient, getProfile } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { PublicHeader } from "@/components/layout/public-header";
import { LiveRefresh } from "@/components/simulation/live-refresh";
import { SignOutButton } from "@/components/mobile/sign-out-button";
import { SimulationDriver } from "@/components/simulation/simulation-driver";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile().catch(() => null);

  // The admin console is its own place: it has its own frame and its own sign-in, apart from the investor and farmer app.
  const path = headers().get("x-pathname") ?? "";
  if (path === "/admin" || path.startsWith("/admin/")) {
    if (profile?.role === "admin") return <AdminFrame profile={profile}>{children}</AdminFrame>;
    return <div className="min-h-dvh bg-transparent">{children}</div>;
  }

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

  if (profile.suspended_at && profile.role !== "admin") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-transparent p-6">
        <div className="w-full max-w-md rounded-2xl border bg-white/90 p-8 text-center shadow-lg">
          <h1 className="text-xl font-semibold tracking-tight">Your account is suspended</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {profile.suspended_reason
              ? `Reason: ${profile.suspended_reason}`
              : "An administrator suspended this account."}{" "}
            You can't invest, vote, list or review until it is restored. Contact support if you think this is a mistake.
          </p>
          <div className="mt-2 flex justify-center">
            <SignOutButton />
          </div>
        </div>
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
