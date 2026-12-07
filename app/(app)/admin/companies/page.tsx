import type { SupabaseClient } from "@supabase/supabase-js";
import { Building2 } from "lucide-react";
import { CompanyReview } from "@/components/admin/company-review";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Company } from "@/lib/types";
import { formatCurrency, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminCompaniesPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;

  const [{ data: queued }, { data: reviewed }, { data: partners }] = await Promise.all([
    admin.from("companies").select("*").eq("status", "queued").order("created_at", { ascending: true }),
    admin.from("companies").select("*").in("status", ["live", "rejected"]).not("reviewed_at", "is", null).order("reviewed_at", { ascending: false }).limit(10),
    admin.from("company_partners").select("company_id"),
  ]);
  const waiting = (queued ?? []) as unknown as Company[];
  const decided = (reviewed ?? []) as unknown as Company[];

  const ownerIds = [...new Set([...waiting, ...decided].map((company) => company.owner_id))];
  const { data: owners } = ownerIds.length ? await admin.from("profiles").select("id, full_name, email").in("id", ownerIds) : { data: [] };
  const ownerById = new Map(((owners ?? []) as { id: string; full_name: string; email: string }[]).map((owner) => [owner.id, owner]));
  const partnerCount = new Map<string, number>();
  for (const row of (partners ?? []) as { company_id: string }[]) partnerCount.set(row.company_id, (partnerCount.get(row.company_id) ?? 0) + 1);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Company approvals</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        New companies wait here. Approve to list a company on the market, or reject to refund its capital deposit.
      </p>

      <h2 className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Waiting ({waiting.length})</h2>
      {waiting.length === 0 ? (
        <EmptyState icon={Building2} title="Nothing waiting" description="New company registrations from businesses and the simulation show up here." className="mt-3" />
      ) : (
        <ul className="mt-3 divide-y divide-black/15 border-y border-black/15">
          {waiting.map((company) => {
            const owner = ownerById.get(company.owner_id);
            return (
              <li key={company.id} className="grid gap-4 py-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-10">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">
                    {company.name} <span className="font-mono text-sm tracking-widest text-muted-foreground">{company.ticker}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {owner?.full_name ?? "Unknown owner"}
                    {owner?.email?.endsWith("@demo.clover.app") ? " · demo bot" : ""} · {company.sector}
                  </p>
                  {company.description ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{company.description}</p> : null}
                  <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Deposit</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrency(Number(company.deposit), { compact: true })}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Price</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrency(Number(company.initial_price))}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Partners</dt>
                      <dd className="font-semibold tabular-nums">{partnerCount.get(company.id) ?? 0}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">Submitted {formatDateTime(company.created_at)}</p>
                </div>
                <CompanyReview companyId={company.id} ticker={company.ticker} />
              </li>
            );
          })}
        </ul>
      )}

      {decided.length > 0 ? (
        <>
          <h2 className="mt-10 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Recent decisions</h2>
          <ul className="mt-3 divide-y divide-black/10 border-y border-black/10">
            {decided.map((company) => (
              <li key={company.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {company.name} <span className="font-mono text-xs text-muted-foreground">{company.ticker}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ownerById.get(company.owner_id)?.full_name ?? "Owner"} · {company.reviewed_at ? formatDateTime(company.reviewed_at) : ""}
                    {company.review_note ? ` · ${company.review_note}` : ""}
                  </p>
                </div>
                <StatusBadge status={company.status === "live" ? "approved" : "rejected"} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
