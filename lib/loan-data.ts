import type { SupabaseClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";
import { isBotEmail } from "@/lib/bots";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Loan } from "@/lib/types";

export type LoanRow = Loan & {
  /** Names are only shown to the two people in a loan. */
  lender_name: string | null;
  borrower_name: string | null;
  lender_is_bot: boolean;
  mine: boolean;
};

/** Every loan on one opportunity. Rates and amounts are open to see; people and accounts are not. */
export async function loadLoanBoard(listingId: string, user: User | null): Promise<LoanRow[]> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data } = await db
    .from("loans")
    .select("*, lender:lender_id(full_name, email), borrower:borrower_id(full_name)")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: true });
  type Raw = Loan & { lender: { full_name: string; email: string | null } | null; borrower: { full_name: string } | null };
  return ((data ?? []) as unknown as Raw[]).map((row) => {
    const mine = Boolean(user && (row.lender_id === user.id || row.borrower_id === user.id));
    const { lender, borrower, ...loan } = row;
    return {
      ...loan,
      lender_name: mine ? (lender?.full_name ?? null) : null,
      borrower_name: mine ? (borrower?.full_name ?? null) : null,
      lender_is_bot: isBotEmail(lender?.email),
      mine,
      // Bank details only ever go to the people in the loan.
      repay_bank_name: mine ? row.repay_bank_name : null,
      repay_account_number: mine ? row.repay_account_number : null,
      repay_account_name: mine ? row.repay_account_name : null,
    };
  });
}

export function loanSummary(loans: Pick<Loan, "principal" | "rate_pct" | "total_due" | "status">[]) {
  const principal = loans.reduce((sum, loan) => sum + Number(loan.principal), 0);
  const due = loans.reduce((sum, loan) => sum + Number(loan.total_due), 0);
  const repaid = loans.filter((loan) => loan.status === "repaid").reduce((sum, loan) => sum + Number(loan.total_due), 0);
  const weighted = principal > 0 ? loans.reduce((sum, loan) => sum + Number(loan.principal) * Number(loan.rate_pct), 0) / principal : 0;
  return { principal, due, interest: due - principal, repaid, outstanding: due - repaid, averageRate: weighted, count: loans.length };
}
