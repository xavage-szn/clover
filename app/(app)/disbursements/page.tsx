import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, ClipboardList, Vote } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { DisbursementRequest, Listing, Profile } from "@/lib/types";
import { DisbursementRequestForm, TimeLeft } from "./disbursement-actions";

export const dynamic = "force-dynamic";

function ProposalCard({
  request,
  listing,
}: {
  request: DisbursementRequest;
  listing: Listing | undefined;
}) {
  return (
    <Link
      href={`/disbursements/${request.id}`}
      className="group block rounded-lg border bg-card p-5 transition-colors hover:border-foreground/30 hover:bg-muted/30"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {listing?.title ?? "Opportunity"}
          </p>
          <p className="mt-1.5 text-xl font-semibold tracking-tight">{formatCurrency(request.amount)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={request.status} />
          <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{request.purpose}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <TimeLeft deadline={request.voting_ends_at} />
        <span>Voting closes {formatDate(request.voting_ends_at)}</span>
      </div>
    </Link>
  );
}

export default async function DisbursementsPage() {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data: ownListings } = await supabase
    .from("listings")
    .select("*")
    .eq("farmer_id", profile.id)
    .order("created_at", { ascending: false });
  const { data: ownRequests } = await supabase
    .from("disbursement_requests")
    .select("*")
    .eq("farmer_id", profile.id)
    .order("created_at", { ascending: false });

  let investorRequests: DisbursementRequest[] = [];
  if (profile.role === "investor") {
    const { data: investments } = await supabase
      .from("investments")
      .select("listing_id")
      .eq("investor_id", profile.id)
      .eq("status", "active");
    const ids = Array.from(new Set((investments ?? []).map((item) => item.listing_id)));
    if (ids.length) {
      const { data } = await supabase
        .from("disbursement_requests")
        .select("*")
        .in("listing_id", ids)
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      investorRequests = data ?? [];
    }
  } else if (profile.role === "admin") {
    const { data } = await supabase
      .from("disbursement_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    investorRequests = data ?? [];
  }

  const allListings = ownListings ?? [];
  const listingIds = Array.from(
    new Set([
      ...allListings.map((listing) => listing.id),
      ...(ownRequests ?? []).map((request) => request.listing_id),
      ...investorRequests.map((request) => request.listing_id),
    ])
  );
  const { data: relatedListings } = listingIds.length
    ? await supabase.from("listings").select("*").in("id", listingIds)
    : { data: [] as Listing[] };
  const listingById = new Map((relatedListings ?? []).map((listing) => [listing.id, listing]));

  const eligibleListings = allListings.filter((listing) => listing.status === "in_progress");
  const { data: walletRow } = await supabase.from("wallets").select("balance").eq("user_id", profile.id).maybeSingle();
  const available = Number((walletRow as { balance?: number } | null)?.balance ?? 0);

  const farmerContent = (
    <div className="space-y-8">
      <Card className="border-emerald-200 bg-emerald-50/60">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Available to withdraw</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(available)}</p>
          </div>
          <p className="max-w-xs text-xs text-muted-foreground">
            Approved funding requests are credited here as soon as the vote passes.
          </p>
        </CardContent>
      </Card>
      {eligibleListings.length ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Vote className="size-4" />
              Request a disbursement
            </CardTitle>
            <CardDescription>
              Ask investors to release funds from an opportunity you have already raised money for.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DisbursementRequestForm
              listings={eligibleListings.map(({ id, title, amount_raised, pool_value }) => ({
                id,
                title,
                amount_raised,
                pool_value,
              }))}
              defaultBankName={profile.bank_name}
              defaultAccountNumber={profile.bank_account_number}
              defaultAccountName={profile.bank_account_name}
            />
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No projects in progress"
          description="Once a raise is complete, the project starts and you can ask investors to release the money in stages."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/my-listings">View my opportunities</Link>
            </Button>
          }
        />
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Your proposals
        </h2>
        {(ownRequests ?? []).length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {(ownRequests ?? []).map((request) => (
              <ProposalCard key={request.id} request={request} listing={listingById.get(request.listing_id)} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="Nothing requested yet"
            description="Proposals you send to investors will appear here with their current status."
          />
        )}
      </section>
    </div>
  );

  const investorContent = (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Review and vote on proposals from farmers whose opportunities you invested in.
      </p>
      {investorRequests.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {investorRequests.map((request) => (
            <ProposalCard key={request.id} request={request} listing={listingById.get(request.listing_id)} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Vote}
          title="No proposals to vote on"
          description="When a farmer you backed requests funds, it will show up here with a countdown."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/listings">Explore opportunities</Link>
            </Button>
          }
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Funding requests</h1>
        <p className="text-sm text-muted-foreground">
          Money moves only when investors agree. Every release is proposed, voted on (one vote per investor), and recorded.
        </p>
      </header>

      <Tabs
        tabs={
          profile.role === "investor"
            ? [
                {
                  value: "investor",
                  label: `Proposals to vote on${investorRequests.length ? ` (${investorRequests.length})` : ""}`,
                  content: investorContent,
                },
                { value: "farmer", label: "My proposals", content: farmerContent },
              ]
            : [
                { value: "farmer", label: "My proposals", content: farmerContent },
                {
                  value: "investor",
                  label: `Proposals to vote on${investorRequests.length ? ` (${investorRequests.length})` : ""}`,
                  content: investorContent,
                },
              ]
        }
      />
    </div>
  );
}
