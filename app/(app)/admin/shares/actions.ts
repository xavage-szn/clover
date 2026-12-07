"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireAdminPage } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";

export type SellResult = { ok: boolean; message: string; sold: number; cash: number };

type Db = SupabaseClient;

/** Sells shares from the admin's holding into the company's market, paying cash into the admin wallet. */
async function sellInto(db: Db, adminId: string, companyId: string, wanted: number) {
  let sold = 0;
  let cash = 0;
  let units = Math.floor(wanted);
  // The market can only absorb what its reserve holds. Offer less until a sale fits, then carry on.
  for (let attempt = 0; attempt < 14 && units >= 1 && sold < wanted; attempt += 1) {
    const { data, error } = await db.rpc("core_market_order", {
      p_user: adminId,
      p_company_id: companyId,
      p_side: "sell",
      p_units: units,
    });
    if (!error) {
      const result = data as { amount?: number } | null;
      sold += units;
      cash += Number(result?.amount ?? 0);
      units = Math.min(units, Math.floor(wanted - sold));
      continue;
    }
    if (/cannot absorb|too big/i.test(error.message)) {
      units = Math.floor(units / 2);
      continue;
    }
    throw new Error(error.message);
  }
  return { sold, cash };
}

const naira = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;

export async function sellShares(input: { ticker: string; units: number }): Promise<SellResult> {
  const admin = await requireAdminPage();
  const db = createAdminClient() as unknown as Db;
  const { data: company } = await db.from("companies").select("id, ticker, status").eq("ticker", input.ticker.toUpperCase()).maybeSingle();
  const target = company as { id: string; ticker: string; status: string } | null;
  if (!target) return { ok: false, message: "That company does not exist.", sold: 0, cash: 0 };
  if (target.status !== "live") return { ok: false, message: "Shares can only be sold while the company is live.", sold: 0, cash: 0 };

  const { data: holding } = await db.from("company_holdings").select("units").eq("company_id", target.id).eq("user_id", admin.id).maybeSingle();
  const held = Math.floor(Number((holding as { units?: number } | null)?.units ?? 0));
  const wanted = Math.min(held, Math.floor(Number(input.units)));
  if (wanted < 1) return { ok: false, message: held < 1 ? "Clover holds no shares in this company." : "Enter at least 1 share.", sold: 0, cash: 0 };

  try {
    const { sold, cash } = await sellInto(db, admin.id, target.id, wanted);
    revalidatePath("/admin/shares");
    revalidatePath(`/admin/shares/${target.ticker}`);
    revalidatePath("/admin/wallet");
    if (sold < 1) return { ok: false, message: "The market cannot absorb a sale right now. Try again after more buyers arrive.", sold: 0, cash: 0 };
    return {
      ok: true,
      message:
        sold < wanted
          ? `Sold ${sold.toLocaleString("en-NG")} of ${wanted.toLocaleString("en-NG")} shares for ${naira(cash)}. The market's reserve could not take the rest yet.`
          : `Sold ${sold.toLocaleString("en-NG")} ${target.ticker} shares for ${naira(cash)}. The cash is in your wallet.`,
      sold,
      cash,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The sale failed.", sold: 0, cash: 0 };
  }
}

/** Sells every share Clover holds, company by company, as far as each market can take it. */
export async function sellAllShares(): Promise<SellResult> {
  const admin = await requireAdminPage();
  const db = createAdminClient() as unknown as Db;
  const { data } = await db
    .from("company_holdings")
    .select("units, companies(id, status)")
    .eq("user_id", admin.id)
    .gt("units", 0);
  const rows = ((data ?? []) as unknown as { units: number; companies: { id: string; status: string } | null }[]).filter(
    (row) => row.companies && row.companies.status === "live"
  );

  let sold = 0;
  let cash = 0;
  let companies = 0;
  for (const row of rows) {
    try {
      const result = await sellInto(db, admin.id, row.companies!.id, Math.floor(Number(row.units)));
      if (result.sold > 0) companies += 1;
      sold += result.sold;
      cash += result.cash;
    } catch {
      // A company that cannot trade right now is skipped, the others still sell.
    }
  }
  revalidatePath("/admin/shares");
  revalidatePath("/admin/wallet");
  if (sold < 1) return { ok: false, message: "Nothing could be sold right now. Markets need more reserve or the company is not live.", sold: 0, cash: 0 };
  return { ok: true, message: `Sold ${sold.toLocaleString("en-NG")} shares in ${companies} ${companies === 1 ? "company" : "companies"} for ${naira(cash)}.`, sold, cash };
}
