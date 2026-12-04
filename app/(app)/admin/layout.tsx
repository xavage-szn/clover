import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { AdminNav } from "../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = (await getProfile()) as Profile | null;
  if (!profile || profile.role !== "admin") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ShieldCheck className="size-5" />
        </span>
        <div className="space-y-0.5">
          <h1 className="text-2xl font-semibold tracking-tight">Admin console</h1>
          <p className="text-sm text-muted-foreground">
            Review KYC, publish opportunities, resolve disputes and release funds.
          </p>
        </div>
      </header>

      <AdminNav />
      {children}
    </div>
  );
}
