import { requireAdminPage } from "@/lib/admin/guard";
import { Scale } from "lucide-react";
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
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, truncate } from "@/lib/utils";
import type { Listing, Profile } from "@/lib/types";
import { DisputeResolveButton } from "../../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

export default async function AdminDisputesPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin.from("disputes").select("*").order("created_at", { ascending: false });
  const disputes = data ?? [];

  const userIds = Array.from(new Set(disputes.map((item) => item.raised_by)));
  const listingIds = Array.from(
    new Set(disputes.map((item) => item.listing_id).filter(Boolean) as string[])
  );
  const [usersResult, listingsResult] = await Promise.all([
    userIds.length
      ? admin.from("profiles").select("id,full_name,email").in("id", userIds)
      : { data: [] as Pick<Profile, "id" | "full_name" | "email">[] },
    listingIds.length
      ? admin.from("listings").select("id,title").in("id", listingIds)
      : { data: [] as Pick<Listing, "id" | "title">[] },
  ]);
  const userById = new Map((usersResult.data ?? []).map((item) => [item.id, item]));
  const titleById = new Map((listingsResult.data ?? []).map((item) => [item.id, item.title]));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>All cases</CardTitle>
          <CardDescription>{disputes.length} disputes in total</CardDescription>
        </CardHeader>
        <CardContent>
          {disputes.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Raised by</TableHead>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Opened</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {disputes.map((dispute) => {
                  const user = userById.get(dispute.raised_by);
                  return (
                    <TableRow key={dispute.id}>
                      <TableCell>
                        <p className="max-w-64 truncate font-medium">{dispute.subject}</p>
                        {dispute.resolution ? (
                          <p className="max-w-64 truncate text-xs text-muted-foreground" title={dispute.resolution}>
                            {truncate(dispute.resolution, 70)}
                          </p>
                        ) : (
                          <p className="max-w-64 truncate text-xs text-muted-foreground">
                            {truncate(dispute.description, 70)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{user?.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{user?.email ?? ""}</p>
                      </TableCell>
                      <TableCell className="max-w-48 truncate">
                        {dispute.listing_id ? titleById.get(dispute.listing_id) ?? "—" : "General"}
                      </TableCell>
                      <TableCell><StatusBadge status={dispute.status} /></TableCell>
                      <TableCell>{formatDate(dispute.created_at)}</TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <DisputeResolveButton disputeId={dispute.id} subject={dispute.subject} />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={Scale}
              title="No disputes"
              description="Cases raised by users will appear here for review."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
