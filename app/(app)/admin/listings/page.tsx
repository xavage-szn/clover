import { Sprout } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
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
import { ListingDecisionButton } from "../../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

function ListingsTable({
  listings,
  nameById,
}: {
  listings: Listing[];
  nameById: Map<string, string>;
}) {
  if (!listings.length) {
    return (
      <EmptyState
        icon={Sprout}
        title="No opportunities here"
        description="Farmer submissions will appear here for review."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Opportunity</TableHead>
          <TableHead>Farmer</TableHead>
          <TableHead>Model</TableHead>
          <TableHead>Requested</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Submitted</TableHead>
          <TableHead className="text-right">Decision</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {listings.map((listing) => (
          <TableRow key={listing.id}>
            <TableCell>
              <p className="max-w-64 truncate font-medium">{listing.title}</p>
              {listing.rejection_reason ? (
                <p className="max-w-64 truncate text-xs text-destructive" title={listing.rejection_reason}>
                  {listing.rejection_reason}
                </p>
              ) : null}
            </TableCell>
            <TableCell>{nameById.get(listing.farmer_id) ?? "—"}</TableCell>
            <TableCell className="capitalize">{listing.funding_model.replace("_", " ")}</TableCell>
            <TableCell>{formatCurrency(listing.amount_requested)}</TableCell>
            <TableCell><StatusBadge status={listing.status} /></TableCell>
            <TableCell>{formatDate(listing.created_at)}</TableCell>
            <TableCell>
              <div className="flex justify-end gap-2">
                {listing.status !== "active" ? (
                  <ListingDecisionButton listingId={listing.id} title={listing.title} decision="active" />
                ) : null}
                {listing.status !== "rejected" ? (
                  <ListingDecisionButton listingId={listing.id} title={listing.title} decision="rejected" />
                ) : null}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function AdminListingsPage() {
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin.from("listings").select("*").order("created_at", { ascending: false });
  const listings = data ?? [];
  const farmerIds = Array.from(new Set(listings.map((listing) => listing.farmer_id)));
  const { data: farmers } = farmerIds.length
    ? await admin.from("profiles").select("id,full_name").in("id", farmerIds)
    : { data: [] as Pick<Profile, "id" | "full_name">[] };
  const nameById = new Map((farmers ?? []).map((farmer) => [farmer.id, farmer.full_name]));
  const pending = listings.filter((listing) => listing.status === "pending_review");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sprout className="size-4" />
          Listings
        </CardTitle>
        <CardDescription>
          Publish reviewed opportunities or send them back to the farmer with a clear reason.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs
          tabs={[
            {
              value: "pending",
              label: `Pending review (${pending.length})`,
              content: <ListingsTable listings={pending} nameById={nameById} />,
            },
            {
              value: "all",
              label: `All listings (${listings.length})`,
              content: <ListingsTable listings={listings} nameById={nameById} />,
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}
