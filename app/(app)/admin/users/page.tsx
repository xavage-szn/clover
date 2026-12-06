import { requireAdminPage } from "@/lib/admin/guard";
import { ShieldCheck, UsersRound } from "lucide-react";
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
import { formatDate, initials } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import { AddUserButton, SuspendButton } from "@/components/admin/user-actions";
import { KycDecisionButton } from "../../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

function maskAccount(value: string | null) {
  if (!value) return "—";
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : "••••";
}

function UsersTable({ profiles }: { profiles: Profile[] }) {
  if (!profiles.length) {
    return (
      <EmptyState
        icon={UsersRound}
        title="No users here"
        description="Accounts will appear here as people join Clover."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>User</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>KYC</TableHead>
          <TableHead>Bank account</TableHead>
          <TableHead>Joined</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {profiles.map((profile) => (
          <TableRow key={profile.id}>
            <TableCell>
              <div className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
                  {initials(profile.full_name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{profile.full_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
                </div>
              </div>
            </TableCell>
            <TableCell>
              <span className="capitalize">{profile.role}</span>
              {profile.suspended_at ? (
                <p className="mt-1 max-w-44 truncate text-xs font-medium text-destructive" title={profile.suspended_reason ?? "Suspended"}>
                  Suspended{profile.suspended_reason ? `: ${profile.suspended_reason}` : ""}
                </p>
              ) : null}
            </TableCell>
            <TableCell>
              <div className="space-y-1">
                <StatusBadge status={profile.kyc_status} />
                {profile.kyc_rejection_reason ? (
                  <p className="max-w-52 truncate text-xs text-muted-foreground" title={profile.kyc_rejection_reason}>
                    {profile.kyc_rejection_reason}
                  </p>
                ) : null}
              </div>
            </TableCell>
            <TableCell>
              <p className="font-medium">{profile.bank_name ?? "—"}</p>
              <p className="text-xs text-muted-foreground">
                {profile.bank_account_name ?? "—"} · {maskAccount(profile.bank_account_number)}
              </p>
            </TableCell>
            <TableCell>{formatDate(profile.created_at)}</TableCell>
            <TableCell>
              <div className="flex flex-wrap justify-end gap-2">
                {profile.role !== "admin" ? (
                  <SuspendButton userId={profile.id} fullName={profile.full_name} suspended={Boolean(profile.suspended_at)} />
                ) : null}
                {profile.kyc_status !== "verified" ? (
                  <KycDecisionButton userId={profile.id} fullName={profile.full_name} decision="verified" />
                ) : null}
                {profile.kyc_status !== "rejected" ? (
                  <KycDecisionButton userId={profile.id} fullName={profile.full_name} decision="rejected" />
                ) : null}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function AdminUsersPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin.from("profiles").select("*").order("created_at", { ascending: false });
  const profiles = data ?? [];
  const suspended = profiles.filter((profile) => profile.suspended_at);
  const pending = profiles.filter(
    (profile) => profile.kyc_status === "pending" || profile.kyc_status === "not_started"
  );

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4" />
            Users &amp; KYC
          </CardTitle>
          <CardDescription>
            Verify identities, suspend accounts that break the rules, and add people directly. Every action is recorded.
          </CardDescription>
        </div>
        <AddUserButton />
      </CardHeader>
      <CardContent>
        <Tabs
          tabs={[
            { value: "pending", label: `Needs review (${pending.length})`, content: <UsersTable profiles={pending} /> },
            { value: "all", label: `All users (${profiles.length})`, content: <UsersTable profiles={profiles} /> },
            { value: "suspended", label: `Suspended (${suspended.length})`, content: <UsersTable profiles={suspended} /> },
          ]}
        />
      </CardContent>
    </Card>
  );
}
