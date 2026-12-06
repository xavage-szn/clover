import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminNav } from "@/components/admin/admin-nav";
import { getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin?next=/admin");

  if (profile.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card className="bg-white/90">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="size-5 text-amber-600" />
              Admin access only
            </CardTitle>
            <CardDescription>
              You are signed in as {profile.email}, which is a {profile.role} account. The admin console is for
              administrators. Root admins are set up in Supabase by whoever manages the project.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              To make an account an admin, run this once in the Supabase SQL editor with that account&apos;s email:
            </p>
            <pre className="overflow-x-auto rounded-md bg-secondary/60 p-3 text-xs">
{`update public.profiles set role = 'admin' where email = 'you@example.com';`}
            </pre>
            <Button asChild variant="outline" className="bg-white">
              <Link href="/dashboard">Back to my dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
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
