import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  Info,
  MapPin,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { InvestmentProgressBar } from "@/components/mobile/investment-progress-bar";
import { MOCK_OPPORTUNITIES } from "@/lib/mock/opportunities";
import { formatCurrency, percent } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Demo opportunity details",
  description: "Illustrative agro investment opportunity on Clover.",
};

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-black/5 bg-white/75 p-4 shadow-[0_6px_18px_rgba(16,80,48,0.05)]">
      <p className="text-[10px] font-medium text-slate-400">{label}</p>
      <p className="mt-1.5 text-sm font-bold leading-snug text-foreground">{value}</p>
      {note ? <p className="mt-1 text-[10px] leading-snug text-slate-400">{note}</p> : null}
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
  note,
}: {
  title: string;
  icon?: typeof Info;
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <section className="mt-7 rounded-3xl border border-black/5 bg-white/75 p-5 shadow-[0_10px_28px_rgba(16,80,48,0.06)]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
          {Icon ? <Icon className="size-4 text-emerald-700" strokeWidth={1.8} /> : null}
          {title}
        </h2>
        {note ? (
          <span className="shrink-0 rounded-full bg-mint px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-emerald-800">
            {note}
          </span>
        ) : null}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function DemoOpportunityDetailPage({ params }: { params: { id: string } }) {
  const opportunity = MOCK_OPPORTUNITIES.find((item) => item.id === params.id);
  if (!opportunity) notFound();

  const progress = percent(opportunity.raised, opportunity.target);
  const remaining = Math.max(0, opportunity.target - opportunity.raised);
  const sharePrice = Math.max(100, Math.round(opportunity.minimum / 10 / 100) * 100);
  const availableShares = Math.floor(remaining / sharePrice);
  const illustrativeRevenue = Math.round(opportunity.target * 1.6);

  return (
    <div className="animate-page pb-28">
      <header className="flex items-center justify-between gap-3 pt-1">
        <Link
          href="/invest"
          className="inline-flex items-center gap-1.5 rounded-full py-2 text-xs font-semibold text-emerald-700"
        >
          <ArrowLeft className="size-4" /> Back to Invest
        </Link>
        <CloverLogo height={28} />
      </header>

      <div className="mt-5 overflow-hidden rounded-[28px] shadow-[0_16px_36px_rgba(6,78,34,0.16)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={opportunity.image}
          alt={opportunity.name}
          className="h-52 w-full object-cover"
        />
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Demo opportunity
          </span>
          <span className="rounded-full bg-white/70 px-3 py-1 text-[10px] font-semibold text-slate-600">
            {opportunity.category}
          </span>
          <span className="rounded-full bg-white/70 px-3 py-1 text-[10px] font-semibold text-slate-600">
            {opportunity.status ?? "Open"}
          </span>
        </div>
        <h1 className="mt-3 text-balance text-2xl font-bold leading-tight tracking-tight text-foreground">
          {opportunity.name}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" /> {opportunity.location}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 className="size-3.5" /> {opportunity.duration}
          </span>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">{opportunity.description}</p>
      </div>

      <section className="mt-6 rounded-3xl border border-black/5 bg-white/75 p-5 shadow-[0_10px_28px_rgba(16,80,48,0.06)]">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-medium text-slate-400">Funding goal</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatCurrency(opportunity.target)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-medium text-slate-400">Amount raised</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-brand">
              {formatCurrency(opportunity.raised)}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <InvestmentProgressBar value={progress} />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          {formatCurrency(remaining)} still needed to reach the goal · demo figures
        </p>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Ownership offered" value={opportunity.ownership} note="Illustrative" />
        <Stat
          label="Available shares"
          value={`${availableShares.toLocaleString("en-NG")} units`}
          note="Illustrative"
        />
        <Stat label="Share price" value={formatCurrency(sharePrice)} note="Illustrative" />
        <Stat label="Minimum investment" value={formatCurrency(opportunity.minimum)} />
        <Stat label="Duration" value={opportunity.duration} />
        <Stat label="Offer status" value={opportunity.status ?? "Open"} />
      </div>

      <Section title="Financial information" icon={TrendingUp} note="Illustrative">
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Estimated annual revenue</span>
            <span className="font-semibold tabular-nums text-foreground">
              {formatCurrency(illustrativeRevenue, { compact: true })}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-3">
            <span className="text-slate-500">Estimated net margin</span>
            <span className="font-semibold text-foreground">18–24%</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-3">
            <span className="text-slate-500">Payout schedule</span>
            <span className="font-semibold text-foreground">Every 6 months</span>
          </div>
          <p className="pt-1 text-[10px] leading-relaxed text-slate-400">
            These figures are made up for this demo and are not a forecast or a promise of returns.
          </p>
        </div>
      </Section>

      <Section title="Expected dividend" note="Illustrative">
        <p className="text-xs leading-relaxed text-slate-600">
          A dividend of <span className="font-semibold text-brand">8–12% per year</span> is shown for
          illustration only. Real returns depend on the business performance and the agreed terms;
          they are never guaranteed.
        </p>
      </Section>

      <Section title="Founders & owners" icon={Users} note="Placeholders">
        <div className="space-y-3">
          {[
            { name: "Amina Bello", role: "Founder & lead farmer", initials: "AB" },
            { name: "Demo operator", role: "Operations partner (placeholder)", initials: "DO" },
          ].map((person) => (
            <div key={person.name} className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-brand">
                {person.initials}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">{person.name}</p>
                <p className="text-[11px] text-slate-500">{person.role}</p>
              </div>
            </div>
          ))}
          <p className="text-[10px] leading-relaxed text-slate-400">
            Names and roles are placeholders for this demo, not real people.
          </p>
        </div>
      </Section>

      <Section title="Investment risks" icon={Info}>
        <ul className="list-inside list-disc space-y-2 text-xs leading-relaxed text-slate-600">
          <li>Weather, pests and disease can reduce yields and revenue.</li>
          <li>Input and transport costs may rise above the illustrative estimates.</li>
          <li>Buyer offtake agreements may be delayed or renegotiated.</li>
          <li>Dividends and capital repayment are not guaranteed.</li>
          <li>This demo page is for illustration; no money is requested here.</li>
        </ul>
      </Section>

      <Section title="Terms" icon={ShieldCheck} note="Illustrative">
        <ul className="list-inside list-disc space-y-2 text-xs leading-relaxed text-slate-600">
          <li>Minimum investment of {formatCurrency(opportunity.minimum)}.</li>
          <li>{opportunity.ownership} ownership offered at {formatCurrency(sharePrice)} per share.</li>
          <li>Funds would be held in escrow until negotiated terms are accepted.</li>
          <li>Buyers can propose different amounts, terms and timelines before committing.</li>
        </ul>
      </Section>

      <div className="mt-7">
        <Link
          href={`/listings/${opportunity.id}`}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-[#064e26] text-sm font-semibold text-white shadow-[0_12px_28px_rgba(6,78,34,0.28)] transition-transform active:scale-[0.98]"
        >
          Invest now <ArrowRight className="size-4" />
        </Link>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] leading-relaxed text-slate-400">
          <CalendarDays className="size-3 shrink-0" />
          Demo only · you will continue to the live offer flow. All figures are illustrative.
        </p>
      </div>
    </div>
  );
}
