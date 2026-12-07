import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Landmark } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Countdown } from "@/components/simulation/countdown";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";
import type { Loan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Loans" };

type Row = Loan & { listing: { title: string } | null };

export default async function LoansPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/loans");
  if (profile.role === "admin") redirect("/admin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("loans")
    .select("*, listing:listing_id(title)")
    .or(`lender_id.eq.${profile.id},borrower_id.eq.${profile.id}`)
    .order("created_at", { ascending: false });
  const loans = (data ?? []) as unknown as Row[];
  const isFarmer = profile.role === "farmer";
  const outstanding = loans.filter((loan) => loan.status !== "repaid").reduce((sum, loan) => sum + Number(loan.total_due), 0);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Loans</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {loans.length > 0
            ? `${isFarmer ? "You owe" : "You are owed"} ${formatCurrency(outstanding)} across ${loans.filter((l) => l.status !== "repaid").length} open ${loans.filter((l) => l.status !== "repaid").length === 1 ? "loan" : "loans"}.`
            : isFarmer
              ? "Loans lenders give your business show up here."
              : "Loans you give show up here."}
        </p>
      </header>

      {loans.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No loans yet"
          description={isFarmer ? "Post a loan opportunity so lenders can offer you money at their rate." : "Browse loan opportunities and offer an amount and interest rate."}
          className="mt-6"
        />
      ) : (
        <ul className="mt-6 divide-y divide-black/10 border-y border-black/10">
          {loans.map((loan) => (
            <li key={loan.id}>
              <Link
                href={`/listings/${loan.listing_id}/loan`}
                className="group flex flex-wrap items-center justify-between gap-3 py-5 transition-colors hover:bg-white/30"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium group-hover:underline">{loan.listing?.title ?? "Loan"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatCurrency(loan.principal)} at {Number(loan.rate_pct)}% · {formatCurrency(loan.total_due)} to repay ·{" "}
                    {loan.borrower_id === profile.id ? "you borrowed" : "you lent"}
                  </p>
                  {loan.status !== "repaid" ? (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      <Countdown to={loan.due_at} prefix="Due in" closedLabel="Due now" />
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={loan.status} />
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
