import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAdminPage } from "@/lib/admin/guard";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { WithdrawForm } from "../../../portfolio/withdraw/withdraw-form";

export const dynamic = "force-dynamic";

type Row = { id: string; amount: number; bank_name: string; account_number: string; status: string; created_at: string };

/** The admin takes money out of the company revenue account, to a bank. */
export default async function AdminWithdrawPage() {
  const admin = await requireAdminPage();
  const supabase = createClient() as unknown as SupabaseClient;
  const [{ data: wallet }, { data: recent }] = await Promise.all([
    supabase.from("wallets").select("balance").eq("user_id", admin.id).maybeSingle(),
    supabase.from("withdrawals").select("id, amount, bank_name, account_number, status, created_at").eq("user_id", admin.id).order("created_at", { ascending: false }).limit(5),
  ]);
  const available = Number((wallet as { balance?: number } | null)?.balance ?? 0);
  const rows = (recent ?? []) as unknown as Row[];

  return (
    <div className="mx-auto w-full max-w-xl pb-8">
      <Link href="/admin/wallet" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" />
        Wallet
      </Link>
      <header className="mt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Withdraw revenue</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Send revenue to a bank</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Available in the revenue account: <span className="font-semibold text-foreground">{formatCurrency(available)}</span>. Sell shares first if you want
          their value as cash.
        </p>
      </header>

      <div className="mt-8">
        <WithdrawForm
          available={available}
          defaults={{ bank: admin.bank_name ?? "", account: admin.bank_account_number ?? "", name: admin.bank_account_name ?? admin.full_name }}
          successHref="/admin/wallet"
        />
      </div>

      {rows.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Recent withdrawals</h2>
          <ul className="mt-1 divide-y divide-black/10 border-b border-black/10">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums">{formatCurrency(Number(row.amount))}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.bank_name} ending {row.account_number.slice(-4)} · {formatDateTime(row.created_at)}
                  </p>
                </div>
                <StatusBadge status={row.status === "paid" ? "completed" : row.status} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
