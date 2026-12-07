import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowUpRight, FileText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { Contract } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Contracts" };

const LABEL: Record<Contract["kind"], string> = {
  investment: "Investment",
  loan: "Loan",
  company: "Company",
  shares: "Shares",
};

export default async function ContractsPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/contracts");
  if (profile.role === "admin") redirect("/admin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("contracts")
    .select("id, ref, kind, title, business_name, amount, created_at")
    .or(`investor_id.eq.${profile.id},counterparty_id.eq.${profile.id}`)
    .order("created_at", { ascending: false })
    .limit(100);
  const contracts = (data ?? []) as unknown as Pick<Contract, "id" | "ref" | "kind" | "title" | "business_name" | "amount" | "created_at">[];

  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Contracts</h1>
      <p className="mt-1 text-sm text-muted-foreground">Every investment, loan, company registration and share purchase gets a signed contract.</p>
      {contracts.length === 0 ? (
        <EmptyState icon={FileText} title="No contracts yet" description="Your contracts appear here as soon as a deal goes through." className="mt-6" />
      ) : (
        <ul className="mt-6 divide-y divide-black/10 border-y border-black/10">
          {contracts.map((contract) => (
            <li key={contract.id}>
              <Link href={`/contracts/${contract.id}`} className="group flex items-center justify-between gap-3 py-4 hover:bg-white/30">
                <div className="min-w-0">
                  <p className="truncate font-medium group-hover:underline">
                    {contract.business_name} · {LABEL[contract.kind]}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {contract.ref} · {formatCurrency(contract.amount)} · {formatDateTime(contract.created_at)}
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
