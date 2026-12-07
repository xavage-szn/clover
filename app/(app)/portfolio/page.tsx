import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BalanceCard } from "@/components/portfolio/balance-card";
import { VirtualCard } from "@/components/portfolio/virtual-card";
import { ActionMarquee } from "@/components/portfolio/action-marquee";
import { DepositNotice } from "@/components/portfolio/deposit-notice";
import { getCardDetails } from "@/lib/card";
import { settleDeposit } from "@/lib/deposits";
import { loadPortfolio } from "@/lib/portfolio-data";
import { createClient, getProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Portfolio",
  description: "Manage your money: balance, investments, escrow and analytics.",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams?: { deposit?: string | string[]; withdraw?: string | string[]; reason?: string | string[] };
}) {
  const profile = await getProfile();
  if (!profile) return null;

  const openDeposit = Array.isArray(searchParams?.deposit) ? searchParams?.deposit[0] : searchParams?.deposit;
  if (openDeposit === "open") redirect("/portfolio/deposit");

  if (profile.role === "admin") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio</h1>
        <EmptyState
          icon={BriefcaseBusiness}
          title="Admin view"
          description="Use the admin console to review all listings, investments and offers."
          action={
            <Button asChild>
              <Link href="/admin">Open admin console</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const supabase = createClient() as unknown as SupabaseClient;

  // A payment Paystack confirmed after the return page ran (or while it failed) is picked up here,
  // so a paid deposit never stays stuck as pending.
  const { data: pendingDeposits } = await supabase
    .from("transactions")
    .select("reference")
    .eq("user_id", profile.id)
    .eq("type", "deposit")
    .eq("status", "pending")
    .not("reference", "like", "CR-%")
    .order("created_at", { ascending: false })
    .limit(3);
  const pendingReferences = ((pendingDeposits ?? []) as { reference: string }[]).map((row) => row.reference);
  const settled = await Promise.all(pendingReferences.map((reference) => settleDeposit(reference)));
  const recovered = settled.some((result) => result.ok);

  const { isFarmer, listings, investments, available, escrow } = await loadPortfolio(profile);
  const raisedTotal = listings.reduce((sum, item) => sum + Number(item.amount_raised), 0);
  const activeInvestedTotal = investments
    .filter((item) => item.status === "active")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const card = getCardDetails(profile.id, profile.created_at);

  const rawDeposit = searchParams?.deposit;
  const rawWithdraw = searchParams?.withdraw;
  const withdrawStatus = Array.isArray(rawWithdraw) ? rawWithdraw[0] : rawWithdraw;
  const depositStatus = recovered ? "success" : (Array.isArray(rawDeposit) ? rawDeposit[0] : rawDeposit) ?? withdrawStatus;
  const rawReason = searchParams?.reason;
  const failureReason = (Array.isArray(rawReason) ? rawReason[0] : rawReason)?.slice(0, 160);

  return (
    // The page fills the screen exactly, so it never scrolls. The card stays where it is under the navbar.
    <div className="mx-auto flex h-[calc(100dvh-12.5rem-env(safe-area-inset-top))] w-full max-w-xl flex-col overflow-hidden lg:h-[calc(100dvh-8rem)]">
      <DepositNotice status={depositStatus === "success" || depositStatus === "failed" ? depositStatus : null} reason={failureReason} />

      <div className="shrink-0">
        <VirtualCard holder={profile.full_name} last4={card.last4} expiry={card.expiry} balance={available} />
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ActionMarquee isFarmer={isFarmer} />
        <BalanceCard
          available={available}
          invested={isFarmer ? raisedTotal : activeInvestedTotal}
          investedLabel={isFarmer ? "Raised" : "Invested"}
          escrow={escrow}
        />
      </div>
    </div>
  );
}
