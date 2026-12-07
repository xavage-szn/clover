import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { WithdrawForm } from "./withdraw-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Withdraw",
  description: "Send money from your Clover balance to your bank account.",
};

type Row = { id: string; amount: number; bank_name: string; account_number: string; status: string; created_at: string };

export default async function WithdrawPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/portfolio/withdraw");
  if (profile.role === "admin") redirect("/admin");

  const supabase = createClient() as unknown as SupabaseClient;
  const [{ data: wallet }, { data: recent }] = await Promise.all([
    supabase.from("wallets").select("balance").eq("user_id", profile.id).maybeSingle(),
    supabase.from("withdrawals").select("id, amount, bank_name, account_number, status, created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(5),
  ]);
  const available = Number((wallet as { balance?: number } | null)?.balance ?? 0);
  const rows = (recent ?? []) as unknown as Row[];

  return (
    <div className="mx-auto w-full max-w-xl pb-8">
      <Link href="/portfolio" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" />
        Back to portfolio
      </Link>

      <header className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Withdraw</p>
        <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Send money to your bank</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Withdraw from your available balance to a Nigerian bank account.
        </p>
      </header>

      <div className="mt-10">
        <WithdrawForm
          available={available}
          defaults={{
            bank: profile.bank_name ?? "",
            account: profile.bank_account_number ?? "",
            name: profile.bank_account_name ?? profile.full_name,
          }}
        />
      </div>

      {rows.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-sm font-semibold">Recent withdrawals</h2>
          <ul className="mt-3 divide-y divide-black/10 border-y border-black/10">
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
