"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight, Sprout, TrendingUp, UserRound, Wallet, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AccountBalanceCard } from "@/components/mobile/account-balance-card";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { InvestmentProgressBar } from "@/components/mobile/investment-progress-bar";
import { MOCK_OPPORTUNITIES } from "@/lib/mock/opportunities";
import { formatCurrency, percent } from "@/lib/utils";

export type DashboardInvestment = {
  id: string;
  name: string;
  category: string;
  raised: number;
  target: number;
  amount: number;
  status?: string;
  demo?: boolean;
};

export type DashboardOpportunity = {
  id: string;
  name: string;
  category: string;
  location: string;
  raised: number;
  target: number;
  image: string | null;
  returnLabel: string;
};

const shortcuts: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/invest", label: "Farm Projects", icon: Sprout },
  { href: "/profile", label: "Invite Friends", icon: UserPlus },
  { href: "/investments", label: "My Investments", icon: TrendingUp },
  { href: "/portfolio", label: "Portfolio", icon: Wallet },
];

function SectionHeading({ title, href }: { title: string; href: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[17px] font-bold tracking-tight text-foreground">{title}</h2>
      <Link href={href} className="flex items-center gap-0.5 text-xs font-semibold text-emerald-700">
        See all <ChevronRight className="size-3.5" />
      </Link>
    </div>
  );
}

export function MobileDashboard({
  balance,
  firstName,
  investments = [],
  opportunities = [],
}: {
  balance: number;
  firstName: string;
  investments?: DashboardInvestment[];
  opportunities?: DashboardOpportunity[];
}) {
  const router = useRouter();

  const rows: DashboardInvestment[] =
    investments.length > 0
      ? investments
      : MOCK_OPPORTUNITIES.slice(0, 1).map((opportunity) => ({
          id: opportunity.id,
          name: opportunity.name,
          category: opportunity.category,
          raised: opportunity.raised,
          target: opportunity.target,
          amount: opportunity.minimum,
          status: opportunity.status,
          demo: true,
        }));

  return (
    <div className="animate-page pb-28">
      <header className="flex items-center justify-between gap-3 pt-1">
        <Link href="/" aria-label="Clover home" className="shrink-0">
          <CloverLogo height={32} />
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative rounded-full p-2 text-foreground transition-colors hover:bg-white/60"
          >
            <Bell className="size-5" strokeWidth={1.8} />
            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
          </Link>
          <Link
            href="/profile"
            aria-label="Profile"
            className="rounded-full p-2 text-foreground transition-colors hover:bg-white/60"
          >
            <UserRound className="size-5" strokeWidth={1.8} />
          </Link>
        </div>
      </header>

      <div className="mt-7">
        <p className="text-xs font-medium tracking-wide text-emerald-700/80">Good morning</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-foreground">
          {firstName || "there"}
        </h1>
      </div>

      <div className="mt-5">
        <AccountBalanceCard
          balance={balance}
          onInvest={() => router.push("/invest")}
          onWithdraw={() => router.push("/portfolio")}
        />
      </div>

      <section className="mt-7" aria-label="Quick actions">
        <div className="grid grid-cols-2 gap-3">
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className="flex min-w-0 items-center gap-3 rounded-3xl border border-white/60 bg-mint/70 p-4 shadow-[0_8px_22px_rgba(16,80,48,0.06)] transition-transform active:scale-[0.98]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-brand shadow-sm">
                <Icon className="size-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 text-[13px] font-semibold leading-snug text-brand">
                {label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <SectionHeading title="Active Investments" href="/investments" />
        <div className="mt-3 space-y-3">
          {rows.map((investment) => (
            <Link
              key={investment.id}
              href={investment.demo ? `/invest/${investment.id}` : `/listings/${investment.id}`}
              className="block rounded-3xl border border-black/5 bg-white/80 p-4 shadow-[0_10px_28px_rgba(16,80,48,0.07)] transition-transform active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{investment.name}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{investment.category}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums text-brand">
                    {formatCurrency(investment.amount, { compact: true })}
                  </p>
                  <p className="text-[10px] text-slate-400">invested</p>
                </div>
              </div>
              <div className="mt-3">
                <InvestmentProgressBar value={percent(investment.raised, investment.target)} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className={investment.demo ? "font-semibold text-emerald-700" : ""}>
                  {investment.demo ? "Demo investment" : (investment.status ?? "Active")}
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatCurrency(investment.raised, { compact: true })} of{" "}
                  {formatCurrency(investment.target, { compact: true })}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <SectionHeading title="Investment opportunities" href="/listings" />
        <div className="mt-3 space-y-3">
          {(opportunities.length > 0
            ? opportunities
            : MOCK_OPPORTUNITIES.slice(0, 2).map((item) => ({
                id: item.id,
                name: item.name,
                category: item.category,
                location: item.location,
                raised: item.raised,
                target: item.target,
                image: item.image,
                returnLabel: `${item.ownership} equity`,
              }))
          ).map((opportunity) => {
            const progress = percent(opportunity.raised, opportunity.target);
            return (
              <article
                key={opportunity.id}
                className="rounded-3xl border border-black/5 bg-white/80 p-4 shadow-[0_10px_28px_rgba(16,80,48,0.07)]"
              >
                <div className="flex gap-3">
                  {opportunity.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={opportunity.image} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />
                  ) : (
                    <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700">
                      <Sprout className="size-7" strokeWidth={1.6} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                      {opportunity.returnLabel}
                    </span>
                    <p className="mt-1 truncate text-sm font-bold text-foreground">{opportunity.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {opportunity.category} · {opportunity.location}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <InvestmentProgressBar value={progress} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      Raised · {progress}% of {formatCurrency(opportunity.target, { compact: true })}
                    </p>
                    <p className="text-sm font-bold tabular-nums text-foreground">
                      {formatCurrency(opportunity.raised, { compact: true })}
                    </p>
                  </div>
                  <Link
                    href={`/listings/${opportunity.id}`}
                    className="rounded-full bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white shadow-[0_8px_18px_rgba(16,124,65,0.25)] transition-transform active:scale-95"
                  >
                    Invest
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
