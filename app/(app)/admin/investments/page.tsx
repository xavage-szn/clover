import { requireAdminPage } from "@/lib/admin/guard";
import { CircleDollarSign, TrendingUp } from "lucide-react";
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
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Investment, Listing, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminInvestmentsPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin
    .from("investments")
    .select("*")
    .order("created_at", { ascending: false });
  const investments = data ?? [];

  const listingIds = Array.from(new Set(investments.map((item) => item.listing_id)));
  const investorIds = Array.from(new Set(investments.map((item) => item.investor_id)));
  const [listingsResult, investorsResult] = await Promise.all([
    listingIds.length
      ? admin.from("listings").select("id,title,farmer_id").in("id", listingIds)
      : { data: [] as Pick<Listing, "id" | "title" | "farmer_id">[] },
    investorIds.length
      ? admin.from("profiles").select("id,full_name,email").in("id", investorIds)
      : { data: [] as Pick<Profile, "id" | "full_name" | "email">[] },
  ]);
  const listingById = new Map((listingsResult.data ?? []).map((item) => [item.id, item]));
  const investorById = new Map((investorsResult.data ?? []).map((item) => [item.id, item]));

  const active = investments.filter((item) => item.status === "active");
  const total = active.reduce((sum, item) => sum + Number(item.amount), 0);
  const largest = active.reduce((max, item) => Math.max(max, Number(item.amount)), 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Investments"
          value={String(investments.length)}
          hint="All time"
          icon={TrendingUp}
        />
        <StatCard
          label="Active capital"
          value={formatCurrency(total, { compact: true })}
          hint="Currently invested"
          icon={CircleDollarSign}
        />
        <StatCard
          label="Largest single investment"
          value={formatCurrency(largest, { compact: true })}
          icon={TrendingUp}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="size-4" />
            Investments
          </CardTitle>
          <CardDescription>Every investment joined with its investor and opportunity.</CardDescription>
        </CardHeader>
        <CardContent>
          {investments.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Investor</TableHead>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Invested</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {investments.map((investment: Investment) => {
                  const investor = investorById.get(investment.investor_id);
                  const listing = listingById.get(investment.listing_id);
                  return (
                    <TableRow key={investment.id}>
                      <TableCell>
                        <p className="font-medium">{investor?.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{investor?.email ?? ""}</p>
                      </TableCell>
                      <TableCell className="max-w-64 truncate">{listing?.title ?? "—"}</TableCell>
                      <TableCell className="font-medium">{formatCurrency(investment.amount)}</TableCell>
                      <TableCell><StatusBadge status={investment.status} /></TableCell>
                      <TableCell>{formatDate(investment.created_at)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No investments yet"
              description="Investments will appear here as people back opportunities."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
