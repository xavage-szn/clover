import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

type WithCompany = { company_id?: string | null };

/** Marks listings that belong to a verified company and puts them first. Order is otherwise kept. */
export async function withVerifiedFirst<T extends WithCompany>(listings: T[]): Promise<(T & { company_verified: boolean })[]> {
  const ids = [...new Set(listings.map((listing) => listing.company_id).filter((id): id is string => Boolean(id)))];
  let verified = new Set<string>();
  if (ids.length > 0) {
    const admin = createAdminClient() as unknown as SupabaseClient;
    const { data } = await admin.from("companies").select("id").eq("verified", true).in("id", ids);
    verified = new Set(((data ?? []) as { id: string }[]).map((row) => row.id));
  }
  const marked = listings.map((listing) => ({
    ...listing,
    company_verified: Boolean(listing.company_id && verified.has(listing.company_id)),
  }));
  // Array.sort is stable, so equal rows keep their newest-first order.
  return marked.sort((a, b) => Number(b.company_verified) - Number(a.company_verified));
}
