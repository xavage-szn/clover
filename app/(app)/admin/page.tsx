import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  CircleDollarSign,
  ClipboardList,
  MessageSquareWarning,
  UsersRound,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Listing, Profile } from "@/lib/types";
import { RunPayoutButton } from "../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

function destinationLabel(request: { bank_account_name: string; bank_name: string; bank_account_number: string }) {
  const digits = request.bank_account_number.replace(/\D/g, "");
  return `${request.bank_account_name} · ${request.bank_name} •••• ${digits.slice(-4)}`;
}

export default async function AdminOverviewPage() {
  const admin = createAdminClient() as unknown as SupabaseClient;

  const [usersResult, activeListingsResult, investmentsResult, openDisputesResult] = await Promise.all([
    admin.from("profiles").select("*", { count: "exact", head: true }),
    admin.from("listings").select("*", { count: "exact", head: true }).eq("status", "active"),
    admin.from("investments").select("amount").eq("status", "active"),
    admin
      .from("disputes")
      .select("*", { count: "exact", head: true })
      .in("status", ["open", "under_review"]),
  ]);

  const totalInvested = (investmentsResult.data ?? []).reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const [pendingListingsResult, recentDisputesResult, recentRequestsResult] = await Promise.all([
    admin
      .from("listings")
      .select("*")
      .eq("status", "pending_review")
      .order("created_at", { ascending: false })
      .limit(5),
    admin.from("disputes").select("*").order("created_at", { ascending: false }).limit(5),
    admin
      .from("disbursement_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const pendingListings = pendingListingsResult.data ?? [];
  const recentDisputes = recentDisputesResult.data ?? [];
  const recentRequests = recentRequestsResult.data ?? [];

  const profileIds = Array.from(
    new Set([
      ...pendingListings.map((item) => item.farmer_id),
      ...recentDisputes.map((item) => item.raised_by),
    ])
  );
  const listingIds = Array.from(new Set(recentRequests.map((item) => item.listing_id)));
  const [profilesResult, listingsResult] = await Promise.all([
    profileIds.length ? admin.from("profiles").select("id,full_name").in("id", profileIds) : { data: [] as Pick<Profile, "id" | "full_name">[] },
    listingIds.length ? admin.from("listings").select("id,title").in("id", listingIds) : { data: [] as Pick<Listing, "id" | "title">[] },
  ]);
  const nameById = new Map((profilesResult.data ?? []).map((item) => [item.id, item.full_name]));
  const titleById = new Map((listingsResult.data ?? []).map((item) => [item.id, item.title]));

  const listingsTab = (
    <div className="space-y-3">
      {pendingListings.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opportunity</TableHead>
              <TableHead>Farmer</TableHead>
              <TableHead>Requested</TableHead>
              <TableHead>Submitted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pendingListings.map((listing) => (
              <TableRow key={listing.id}>
                <TableCell className="font-medium">{listing.title}</TableCell>
                <TableCell>{nameById.get(listing.farmer_id) ?? "—"}</TableCell>
                <TableCell>{formatCurrency(listing.amount_requested)}</TableCell>
                <TableCell>{formatDate(listing.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="Nothing to review"
          description="New opportunities will appear here as soon as farmers submit them."
        />
      )}
      <Link href="/admin/listings" className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
        Manage listings <ArrowUpRight className="size-3.5" />
      </Link>
    </div>
  );

  const disputesTab = (
    <div className="space-y-3">
      {recentDisputes.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Subject</TableHead>
              <TableHead>Raised by</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Opened</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentDisputes.map((dispute) => (
              <TableRow key={dispute.id}>
                <TableCell className="font-medium">{dispute.subject}</TableCell>
                <TableCell>{nameById.get(dispute.raised_by) ?? "—"}</TableCell>
                <TableCell><StatusBadge status={dispute.status} /></TableCell>
                <TableCell>{formatDate(dispute.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          icon={MessageSquareWarning}
          title="No disputes"
          description="Cases raised by users will show up here for review."
        />
      )}
      <Link href="/admin/disputes" className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
        Manage disputes <ArrowUpRight className="size-3.5" />
      </Link>
    </div>
  );

  const payoutsTab = (
    <div className="space-y-3">
      {recentRequests.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opportunity</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Requested</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentRequests.map((request) => (
              <TableRow key={request.id}>
                <TableCell className="font-medium">{titleById.get(request.listing_id) ?? "—"}</TableCell>
                <TableCell>{formatCurrency(request.amount)}</TableCell>
                <TableCell><StatusBadge status={request.status} /></TableCell>
                <TableCell>{formatDate(request.created_at)}</TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    {request.status === "approved" ? (
                      <RunPayoutButton
                        requestId={request.id}
                        amount={Number(request.amount)}
                        destination={destinationLabel(request)}
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          icon={Banknote}
          title="No funding requests"
          description="Farmer proposals appear here once they ask investors to release funds."
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Users"
          value={String(usersResult.count ?? 0)}
          hint="Registered accounts"
          icon={UsersRound}
        />
        <StatCard
          label="Active listings"
          value={String(activeListingsResult.count ?? 0)}
          hint="Open for investment"
          icon={ClipboardList}
        />
        <StatCard
          label="Total invested"
          value={formatCurrency(totalInvested, { compact: true })}
          hint="Across active investments"
          icon={CircleDollarSign}
        />
        <StatCard
          label="Open disputes"
          value={String(openDisputesResult.count ?? 0)}
          hint="Need an admin response"
          icon={MessageSquareWarning}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>What needs attention across the marketplace</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs
            tabs={[
              { value: "listings", label: "Listings to review", content: listingsTab },
              { value: "disputes", label: "Disputes", content: disputesTab },
              { value: "payouts", label: "Funding requests", content: payoutsTab },
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
