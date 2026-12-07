import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/admin/guard";
import { loadPlatformOverview } from "@/lib/admin/revenue";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { SendFundsForm } from "./send-funds-form";

export const dynamic = "force-dynamic";

export default async function SendFundsPage() {
  await requireAdminPage();
  const db = createAdminClient() as unknown as SupabaseClient;
  const [overview, log] = await Promise.all([
    loadPlatformOverview(),
    db.from("admin_audit_log").select("id, target_id, details, created_at").eq("action", "send_funds").order("created_at", { ascending: false }).limit(15),
  ]);
  const sent = (log.data ?? []) as { id: string; target_id: string | null; details: { amount?: number; note?: string | null } | null; created_at: string }[];
  const ids = Array.from(new Set(sent.map((entry) => entry.target_id).filter(Boolean))) as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map(((people ?? []) as { id: string; full_name: string }[]).map((person) => [person.id, person.full_name]));

  return (
    <div className="mx-auto w-full max-w-xl pb-6">
      <Link href="/admin/wallet" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" />
        Wallet
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Send funds</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Paid from your wallet, which holds the platform's fees. Available now: <span className="font-semibold text-foreground">{formatCurrency(overview.treasuryBalance)}</span>
      </p>

      <div className="mt-6 border-t border-black/10 pt-6">
        <SendFundsForm />
      </div>

      <h2 className="mt-10 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Recent transfers</h2>
      {sent.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing sent yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
          {sent.map((entry) => (
            <li key={entry.id} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{names.get(entry.target_id ?? "") ?? "A user"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {entry.details?.note ? `${entry.details.note} · ` : ""}
                  {formatDateTime(entry.created_at)}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(Number(entry.details?.amount ?? 0))}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
