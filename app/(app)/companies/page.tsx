import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowUpRight, Building2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";
import type { Company } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My companies" };

export default async function CompaniesPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/companies");
  if (profile.role !== "farmer") redirect("/trade");

  const supabase = createClient() as unknown as SupabaseClient;
  await supabase.rpc("release_due_companies");
  const { data } = await supabase.from("companies").select("*").eq("owner_id", profile.id).order("created_at", { ascending: false });
  const companies = (data ?? []) as unknown as Company[];

  return (
    <div className="mx-auto w-full max-w-2xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My companies</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Register your company with a capital deposit. An admin approves it, then you can list shares as opportunities and pay to get verified.
          </p>
        </div>
        {companies.length < 3 ? (
          <Button asChild>
            <Link href="/companies/new">
              <Plus />
              Register a company
            </Link>
          </Button>
        ) : null}
      </header>

      {companies.length === 0 ? (
        <EmptyState icon={Building2} title="No company yet" description="Choose a ticker and an opening share price to register your first company." className="mt-6" />
      ) : (
        <ul className="mt-6 divide-y divide-black/10 border-y border-black/10">
          {companies.map((company) => (
            <li key={company.id}>
              <Link href={`/trade/${company.ticker}`} className="group flex items-center justify-between gap-3 py-5 hover:bg-white/30">
                <div className="min-w-0">
                  <p className="font-semibold group-hover:underline">
                    {company.name} <span className="text-muted-foreground">· {company.ticker}</span>
                    {company.verified ? <VerifiedBadge className="ml-1.5" /> : null}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatCurrency(company.price)} a share · {Number(company.total_shares).toLocaleString("en-NG")} shares ·{" "}
                    {formatCurrency(Number(company.price) * Number(company.total_shares), { compact: true })} value
                  </p>
                  {company.status === "rejected" && company.review_note ? (
                    <p className="mt-1 text-xs text-destructive">Reason: {company.review_note}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={company.status} />
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
