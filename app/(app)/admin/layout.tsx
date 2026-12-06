import { ShieldCheck } from "lucide-react";
import { AdminLogin } from "@/components/admin/admin-login";
import { AdminNav } from "@/components/admin/admin-nav";
import { getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = (await getProfile()) as Profile | null;

  // Anyone can open /admin. Only an admin account gets past the sign-in, and only that account is let in.
  if (!profile || profile.role !== "admin") {
    return <AdminLogin signedInAs={profile ? profile.email : null} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
          <ShieldCheck className="size-5" />
        </span>
        <div className="space-y-0.5">
          <h1 className="text-2xl font-semibold tracking-tight">Clover admin</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as {profile.full_name}. Events, metrics, users, projects, reviews and the market simulation.
          </p>
        </div>
      </header>

      <AdminNav />
      {children}
    </div>
  );
}
