import { StageBadge } from "@/components/listings/stage-badge";
import { requireAdminPage } from "@/lib/admin/guard";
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
import { Ban } from "lucide-react";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { RiskBadge } from "@/components/admin/risk-badge";
import { loadRisk, type ListingRisk } from "@/lib/admin/risk-data";
import { fundingLabel } from "@/lib/listing-meta";
import { closeListingAction } from "../platform-actions";
import { ListingDecisionButton } from "../../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

function ListingsTable({
  listings,
  nameById,
  riskById,
}: {
  listings: Listing[];
  nameById: Map<string, string>;
  riskById: Map<string, ListingRisk>;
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
          <TableHead>Raised</TableHead>
          <TableHead>Risk</TableHead>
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
            <TableCell>{fundingLabel(listing.funding_model)}</TableCell>
            <TableCell>
              <p className="tabular-nums">{formatCurrency(listing.amount_raised, { compact: true })}</p>
              <p className="text-xs text-muted-foreground tabular-nums">of {formatCurrency(listing.amount_requested, { compact: true })}</p>
            </TableCell>
            <TableCell>
              {riskById.get(listing.id) ? (
                <div className="space-y-1">
                  <RiskBadge risk={riskById.get(listing.id)!.risk} />
                  <p className="text-xs text-muted-foreground">
                    {riskById.get(listing.id)!.average === null
                      ? "No reviews"
                      : `${riskById.get(listing.id)!.average!.toFixed(1)}★ · ${riskById.get(listing.id)!.reviewCount}`}
                  </p>
                </div>
              ) : (
                "—"
              )}
            </TableCell>
            <TableCell><StageBadge listing={listing} /></TableCell>
            <TableCell>{formatDate(listing.created_at)}</TableCell>
            <TableCell>
              <div className="flex justify-end gap-2">
                {listing.status === "pending_review" || listing.status === "rejected" ? (
                  <ListingDecisionButton listingId={listing.id} title={listing.title} decision="active" />
                ) : null}
                {listing.status === "pending_review" ? (
                  <ListingDecisionButton listingId={listing.id} title={listing.title} decision="rejected" />
                ) : null}
                {listing.status === "active" || listing.status === "in_progress" ? (
                  <ConfirmAction
                    label={listing.status === "active" ? "Close and refund" : "End and settle"}
                    title={listing.status === "active" ? "Close this raise and refund investors?" : "End this project now and settle it?"}
                    description={
                      listing.status === "active"
                        ? "Every investor is refunded and the project is closed."
                        : "Investors are paid out at the current value and the project matures immediately."
                    }
                    reasonLabel="Reason (optional)"
                    variant="destructive"
                    submit={(reason) => closeListingAction(listing.id, reason)}
                    icon={Ban}
                  />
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
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { projects } = await loadRisk(admin);
  const listings = projects.map((project) => project.listing);
  const riskById = new Map(projects.map((project) => [project.listing.id, project]));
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
          Projects
        </CardTitle>
        <CardDescription>
          Publish reviewed opportunities, send them back with a reason, or end a project early. The risk score blends reviews, disputes, rejected funding requests and pool health. Hover it for the breakdown.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs
          tabs={[
            {
              value: "pending",
              label: `Pending review (${pending.length})`,
              content: <ListingsTable listings={pending} nameById={nameById} riskById={riskById} />,
            },
            {
              value: "all",
              label: `All listings (${listings.length})`,
              content: <ListingsTable listings={listings} nameById={nameById} riskById={riskById} />,
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}
