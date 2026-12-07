import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ArrowUpRight, Coins, Send } from "lucide-react";
import { VirtualCard } from "@/components/portfolio/virtual-card";
import { requireAdminPage } from "@/lib/admin/guard";
import { FEE_STREAMS, loadPlatformOverview } from "@/lib/admin/revenue";
import { getCardDetails } from "@/lib/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

const circle =
  "flex size-10 items-center justify-center rounded-full border border-black/80 transition-all duration-300 group-hover:bg-black group-hover:text-white";

/** The company revenue account: a black platinum card that stays put, with the ways to move the money below it. */
export default async function AdminWalletPage() {
  const admin = await requireAdminPage();
  const db = createAdminClient() as unknown as SupabaseClient;
  const [overview, holdings] = await Promise.all([
    loadPlatformOverview(),
    db.from("company_holdings").select("units, companies(price)").eq("user_id", admin.id).gt("units", 0),
  ]);
  const card = getCardDetails(admin.id, admin.created_at);

  const moneyStreams = FEE_STREAMS.filter((stream) => stream.kind !== "shares");
  const revenueTotal = moneyStreams.reduce((sum, stream) => sum + overview.revenue[stream.kind].total, 0);
  const revenueDay = moneyStreams.reduce((sum, stream) => sum + overview.revenue[stream.kind].day, 0);
  const sharesValue = ((holdings.data ?? []) as unknown as { units: number; companies: { price: number } | null }[]).reduce(
    (sum, row) => sum + Number(row.units) * Number(row.companies?.price ?? 0),
    0
  );

  const stats = [
    { label: "Revenue, all time", value: formatCurrency(revenueTotal, { compact: true }) },
    { label: "Last 24 hours", value: formatCurrency(revenueDay, { compact: true }) },
    { label: "Shares we hold", value: formatCurrency(sharesValue, { compact: true }) },
  ];
  const buttons = [
    { href: "/admin/send-funds", label: "Send funds", icon: Send },
    { href: "/admin/wallet/withdraw", label: "Withdraw", icon: ArrowUpRight },
    { href: "/admin/profile", label: "Revenue", icon: Coins },
  ];

  return (
    <div className="mx-auto flex h-[calc(100dvh-12.5rem-env(safe-area-inset-top))] w-full max-w-xl flex-col overflow-hidden lg:h-[calc(100dvh-8rem)]">
      <div className="shrink-0">
        <VirtualCard
          variant="platinum"
          tier="Platinum"
          balanceLabel="Revenue balance"
          holder={admin.full_name}
          last4={card.last4}
          expiry={card.expiry}
          balance={overview.treasuryBalance}
        />
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {!overview.ready ? (
          <p className="border-l-2 border-destructive pl-4 text-sm text-muted-foreground">
            The fee tables are not in your database yet, so no revenue is being collected. Run supabase/migrations/20260116000000_platform_fees.sql.
          </p>
        ) : null}

        <ul className="flex items-start justify-center gap-8">
          {buttons.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="group flex flex-col items-center gap-2 text-sm font-semibold">
                <span className={circle}>
                  <Icon className="size-4" />
                </span>
                {label}
              </Link>
            </li>
          ))}
        </ul>

        <dl className="grid grid-cols-3 divide-x divide-black/10 border-y border-black/10">
          {stats.map((stat) => (
            <div key={stat.label} className="px-2 py-3 text-center">
              <dt className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1 truncate text-sm font-semibold tabular-nums sm:text-base">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
