import type { SupabaseClient } from "@supabase/supabase-js";
import { buildContractModel, type ContractModel } from "@/lib/contract-doc";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Contract } from "@/lib/types";

/** A contract the signed-in person is a party to. Row security refuses anyone else. */
export async function loadContract(id: string): Promise<{ contract: Contract; model: ContractModel } | null> {
  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase.from("contracts").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const contract = data as unknown as Contract;

  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data: investor } = await admin.from("profiles").select("full_name").eq("id", contract.investor_id).maybeSingle();
  const { data: counterparty } = contract.counterparty_id
    ? await admin.from("profiles").select("full_name").eq("id", contract.counterparty_id).maybeSingle()
    : { data: null };

  const model = buildContractModel(contract, {
    investor: (investor as { full_name?: string } | null)?.full_name ?? "Investor",
    counterparty: (counterparty as { full_name?: string } | null)?.full_name ?? null,
  });
  return { contract, model };
}
