import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, FileText, Landmark } from "lucide-react";
import { RepayButton } from "@/components/loans/repay-button";
import { SubpageShell } from "@/components/listings/subpage-shell";
import { MetricStrip, type Metric } from "@/components/listings/metric-strip";
import { Countdown } from "@/components/simulation/countdown";
import { BotBadge } from "@/components/offers/bot-watcher";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadLoanBoard, loanSummary } from "@/lib/loan-data";
import { loadListing } from "@/lib/listing-data";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { formatCurrency, formatDateTime, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Loan dashboard" };

export default async function LoanDashboardPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing || listing.funding_model !== "fixed_gain") notFound();
  const user = await getSessionUser();
  const loans = await loadLoanBoard(listing.id, user);
  const summary = loanSummary(loans);
  const isBorrower = user?.id === listing.farmer_id;

  // The contract for each of my loans.
  const supabase = createClient();
  const mineIds = loans.filter((loan) => loan.mine).map((loan) => loan.id);
  const { data: contractRows } = mineIds.length
    ? await supabase.from("contracts").select("id, source_id").in("source_id", mineIds)
    : { data: [] };
  const contractByLoan = new Map(
    ((contractRows ?? []) as unknown as { id: string; source_id: string }[]).map((row) => [row.source_id, row.id])
  );

  const maxRate = Math.max(1, ...loans.map((loan) => Number(loan.rate_pct)));
  const metrics: Metric[] = [
    { label: "Asked", value: formatCurrency(listing.amount_requested, { compact: true }) },
    { label: "Lent", value: formatCurrency(summary.principal, { compact: true }), sub: `${summary.count} ${summary.count === 1 ? "loan" : "loans"}` },
    { label: "Avg rate", value: summary.count ? `${summary.averageRate.toFixed(1)}%` : "—", sub: `asking ${listing.fixed_gain_rate ?? 0}%` },
    { label: "Interest", value: formatCurrency(summary.interest, { compact: true }) },
    { label: "Repaid", value: formatCurrency(summary.repaid, { compact: true }), tone: "up" },
    { label: "Outstanding", value: formatCurrency(summary.outstanding, { compact: true }) },
  ];

  return (
    <SubpageShell
      listingId={listing.id}
      projectTitle={listing.title}
      title="Loan dashboard"
      description={
        summary.count > 0
          ? `${summary.count} ${summary.count === 1 ? "lender has" : "lenders have"} lent ${formatCurrency(summary.principal)}, each at their own rate.`
          : "No loans yet. Lenders offer an amount and an interest rate, and the business accepts the ones it wants."
      }
    >
      <MetricStrip metrics={metrics} />

      <section className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Funding progress</span>
          <span className="text-muted-foreground">
            {formatCurrency(listing.amount_raised)} of {formatCurrency(listing.amount_requested)}
          </span>
        </div>
        <Progress value={percent(listing.amount_raised, listing.amount_requested)} className="h-2.5" />
      </section>

      {loans.length > 0 ? (
        <Card className="bg-white/85 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-base">Rates compared</CardTitle>
            <CardDescription>Every accepted loan on this project and the interest each lender agreed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loans.map((loan, index) => (
              <div key={loan.id} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0 truncate text-xs text-muted-foreground">
                  {loan.mine && user?.id === loan.lender_id ? "You" : `Lender ${index + 1}`}
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-black/5">
                  <div
                    className={loan.status === "repaid" ? "h-full rounded-full bg-emerald-400" : "h-full rounded-full bg-emerald-600"}
                    style={{ width: `${Math.max(6, (Number(loan.rate_pct) / maxRate) * 100)}%` }}
                  />
                </div>
                <span className="w-24 shrink-0 text-right font-medium tabular-nums">
                  {Number(loan.rate_pct)}% · {formatCurrency(loan.principal, { compact: true })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-3" aria-label="Loans">
        {loans.map((loan, index) => {
          const isLender = user?.id === loan.lender_id;
          const contractId = contractByLoan.get(loan.id);
          return (
            <Card key={loan.id} className={loan.mine ? "border-emerald-600/30 bg-white/90" : "bg-white/80"}>
              <CardContent className="space-y-3 py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Landmark className="size-4 text-emerald-700" />
                    {isLender ? "Your loan" : loan.mine ? (loan.lender_name ?? "A lender") : `Lender ${index + 1}`}
                    {loan.lender_is_bot ? <BotBadge /> : null}
                  </p>
                  <StatusBadge status={loan.status} />
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Principal</dt>
                    <dd className="font-semibold tabular-nums">{formatCurrency(loan.principal)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Interest</dt>
                    <dd className="font-semibold tabular-nums">{Number(loan.rate_pct)}%</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">To repay</dt>
                    <dd className="font-semibold tabular-nums">{formatCurrency(loan.total_due)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{loan.status === "repaid" ? "Repaid" : "Due"}</dt>
                    <dd className="text-sm font-medium">
                      {loan.status === "repaid" ? (
                        formatDateTime(loan.repaid_at)
                      ) : (
                        <Countdown to={loan.due_at} closedLabel="Due now" icon={false} />
                      )}
                    </dd>
                  </div>
                </dl>

                {loan.mine && loan.repay_account_number ? (
                  <p className="text-xs text-muted-foreground">
                    Repayment account: {loan.repay_account_name}, {loan.repay_bank_name} ending {loan.repay_account_number.slice(-4)}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  {isBorrower && loan.status !== "repaid" ? <RepayButton loanId={loan.id} amount={Number(loan.total_due)} /> : null}
                  {contractId ? (
                    <Link
                      href={`/contracts/${contractId}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
                    >
                      <FileText className="size-4" />
                      View contract
                    </Link>
                  ) : null}
                  {loan.status === "repaid" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <BadgeCheck className="size-4" />
                      Paid in full
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </SubpageShell>
  );
}
