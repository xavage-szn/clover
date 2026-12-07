import type { SupabaseClient } from "@supabase/supabase-js";
import { Banknote } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDate } from "@/lib/utils";
import { RunPayoutButton } from "../../disbursements/disbursement-actions";

export const dynamic = "force-dynamic";

type Request = {
  id: string;
  listing_id: string;
  amount: number;
  status: string;
  created_at: string;
  bank_account_name: string;
  bank_name: string;
  bank_account_number: string;
};

function destinationLabel(request: Request) {
  const digits = request.bank_account_number.replace(/\D/g, "");
  return `${request.bank_account_name} · ${request.bank_name} •••• ${digits.slice(-4)}`;
}

export default async function AdminPayoutsPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin.from("disbursement_requests").select("*").order("created_at", { ascending: false }).limit(60);
  const requests = (data ?? []) as unknown as Request[];
  const ids = [...new Set(requests.map((request) => request.listing_id))];
  const { data: listings } = ids.length ? await admin.from("listings").select("id, title").in("id", ids) : { data: [] };
  const titleById = new Map(((listings ?? []) as { id: string; title: string }[]).map((item) => [item.id, item.title]));

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Funding requests</h1>
      <p className="mt-1 text-sm text-muted-foreground">Requests farmers made to use project funds. Approved ones are paid out from here.</p>
      {requests.length === 0 ? (
        <EmptyState icon={Banknote} title="No funding requests" description="Farmer proposals appear here once they ask investors to release funds." className="mt-6" />
      ) : (
        <ul className="mt-5 divide-y divide-black/10 border-y border-black/10">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{titleById.get(request.listing_id) ?? "Opportunity"}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDate(request.created_at)}</p>
              </div>
              <p className="font-semibold tabular-nums">{formatCurrency(Number(request.amount))}</p>
              <StatusBadge status={request.status} />
              <div className="min-w-[8rem] text-right">
                {request.status === "approved" ? (
                  <RunPayoutButton requestId={request.id} amount={Number(request.amount)} destination={destinationLabel(request)} />
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
