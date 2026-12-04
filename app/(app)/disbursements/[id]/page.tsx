import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Banknote, CalendarClock, ShieldCheck, Target } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDateTime, percent } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import { DisbursementActions as DisbursementActionsClient } from "../disbursement-actions";

export const dynamic = "force-dynamic";

function maskAccount(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : "••••";
}

export default async function DisbursementDetailPage({ params }: { params: { id: string } }) {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data: request } = await supabase
    .from("disbursement_requests")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (!request) notFound();

  const [listingResult, votesResult, investmentsResult] = await Promise.all([
    supabase.from("listings").select("*").eq("id", request.listing_id).maybeSingle(),
    supabase.from("disbursement_votes").select("*").eq("request_id", request.id),
    supabase
      .from("investments")
      .select("id, investor_id, amount, status")
      .eq("listing_id", request.listing_id),
  ]);

  const listing = listingResult.data;
  const investments = (investmentsResult.data ?? []).filter((item) => item.status === "active");
  const totalInvested = investments.reduce((sum, item) => sum + Number(item.amount), 0);

  const investmentByInvestor = new Map<string, number>();
  for (const investment of investments) {
    investmentByInvestor.set(
      investment.investor_id,
      (investmentByInvestor.get(investment.investor_id) ?? 0) + Number(investment.amount)
    );
  }

  let approveWeight = 0;
  let rejectWeight = 0;
  let approveCount = 0;
  let rejectCount = 0;
  for (const vote of votesResult.data ?? []) {
    const weight = investmentByInvestor.get(vote.investor_id) ?? 0;
    if (vote.vote === "approve") {
      approveWeight += weight;
      approveCount += 1;
    } else {
      rejectWeight += weight;
      rejectCount += 1;
    }
  }

  const approveShare = percent(approveWeight, totalInvested);
  const rejectShare = percent(rejectWeight, totalInvested);
  const userVote = (votesResult.data ?? []).find((vote) => vote.investor_id === profile.id)?.vote ?? null;
  const canVote = request.status === "pending" && investmentByInvestor.has(profile.id);

  return (
    <div className="space-y-6">
      <Link
        href="/disbursements"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft />
        Back to funding requests
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Disbursement proposal</h1>
          <p className="text-sm text-muted-foreground">
            {listing?.title ?? "Opportunity"} · requested {formatDateTime(request.created_at)}
          </p>
        </div>
        <StatusBadge status={request.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Banknote className="size-4" />
                {formatCurrency(request.amount)}
              </CardTitle>
              <CardDescription>Amount requested from investor funds</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-md border bg-muted/30 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Purpose</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{request.purpose}</p>
              </div>

              <Separator />

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Destination
                  </p>
                  <p className="mt-2 text-sm font-medium">{request.bank_account_name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {request.bank_name} · {maskAccount(request.bank_account_number)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Voting deadline
                  </p>
                  <p className="mt-2 flex items-center gap-2 text-sm font-medium">
                    <CalendarClock className="size-4 text-muted-foreground" />
                    {formatDateTime(request.voting_ends_at)}
                  </p>
                </div>
              </div>

              {request.failure_reason ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {request.failure_reason}
                </p>
              ) : null}
              {request.paystack_reference ? (
                <p className="text-xs text-muted-foreground">
                  Paystack reference: <span className="font-mono">{request.paystack_reference}</span>
                </p>
              ) : null}
            </CardContent>
          </Card>

        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="size-4" />
                Investor vote
              </CardTitle>
              <CardDescription>Weighted by the amount each investor committed</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-emerald-700">Approve</span>
                  <span className="text-muted-foreground">
                    {approveShare}% · {approveCount} {approveCount === 1 ? "vote" : "votes"}
                  </span>
                </div>
                <Progress value={approveShare} indicatorClassName="bg-emerald-600" />
                <p className="text-xs text-muted-foreground">{formatCurrency(approveWeight)}</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-red-700">Reject</span>
                  <span className="text-muted-foreground">
                    {rejectShare}% · {rejectCount} {rejectCount === 1 ? "vote" : "votes"}
                  </span>
                </div>
                <Progress value={rejectShare} indicatorClassName="bg-red-600" />
                <p className="text-xs text-muted-foreground">{formatCurrency(rejectWeight)}</p>
              </div>

              <Separator />

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Total invested</span>
                <span className="font-semibold">{formatCurrency(totalInvested)}</span>
              </div>
              <p className="flex items-start gap-2 rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                Approval needs more than half of all invested capital. Unvoted capital counts as a no.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cast your vote</CardTitle>
              <CardDescription>
                {request.status === "pending"
                  ? "Your decision is private until results are published."
                  : "The voting window is closed for this proposal."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DisbursementActionsClient
                requestId={request.id}
                status={request.status}
                votingEndsAt={request.voting_ends_at}
                userVote={userVote}
                canVote={canVote}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
