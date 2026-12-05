import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  Check,
  Handshake,
  Landmark,
  LockKeyhole,
  MessageSquareText,
  Quote,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/layout/app-shell";
import { PublicHeader } from "@/components/layout/public-header";
import { OpportunitiesFeed, type FeedListing } from "@/components/listings/opportunities-feed";
import { CountUp } from "@/components/landing/count-up";
import { Reveal } from "@/components/landing/reveal";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Listing, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type Stats = { users: number; volume: number; opportunities: number; funded: number };

async function loadStats(): Promise<Stats> {
  const empty: Stats = { users: 0, volume: 0, opportunities: 0, funded: 0 };
  try {
    const admin = createAdminClient() as unknown as SupabaseClient;
    const [users, transactions, listings, investments] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("transactions").select("amount, status, type"),
      admin.from("listings").select("id", { count: "exact", head: true }).eq("status", "active"),
      admin.from("investments").select("amount"),
    ]);
    const volume = ((transactions.data ?? []) as { amount: number; status: string }[])
      .filter((row) => row.status === "completed")
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const funded = ((investments.data ?? []) as { amount: number }[]).reduce(
      (sum, row) => sum + Number(row.amount),
      0
    );
    return {
      users: users.count ?? 0,
      volume,
      opportunities: listings.count ?? 0,
      funded,
    };
  } catch {
    return empty;
  }
}

async function loadListings(): Promise<FeedListing[]> {
  const supabase = createClient() as unknown as SupabaseClient;
  const { data } = await supabase
    .from("listings")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const listings = (data ?? []) as unknown as Listing[];
  if (!listings.length) return listings.map((listing) => ({ ...listing, farmer: null }));

  const farmerIds = [...new Set(listings.map((listing) => listing.farmer_id))];
  const { data: farmers } = await supabase
    .from("profiles")
    .select("id, full_name, city, state")
    .in("id", farmerIds);
  const farmerMap = new Map(
    ((farmers ?? []) as unknown as Pick<Profile, "id" | "full_name" | "city" | "state">[]).map(
      (farmer) => [farmer.id, farmer]
    )
  );
  return listings.map((listing) => ({ ...listing, farmer: farmerMap.get(listing.farmer_id) ?? null }));
}

const steps = [
  {
    number: "01",
    icon: Sprout,
    title: "A farmer lists an opportunity",
    text: "Crop, livestock or agro-processing — with the amount needed, equity or fixed gain, and a clear timeline.",
  },
  {
    number: "02",
    icon: Wallet,
    title: "An investor sends an offer",
    text: "Investors fund their wallet with Paystack, then propose their own terms with a message. Money moves into escrow.",
  },
  {
    number: "03",
    icon: MessageSquareText,
    title: "Both sides negotiate",
    text: "The farmer accepts, adjusts the terms, or rejects. Either party can counter with a message until an agreement is reached.",
  },
  {
    number: "04",
    icon: Landmark,
    title: "Value is returned or invested",
    text: "Accepted offers become investments. Rejected offers return the money to the investor's available balance instantly.",
  },
];

const features = [
  {
    icon: BadgeCheck,
    title: "Role-first onboarding",
    text: "Farmers and investors choose their account type before KYC, so every form asks only the questions that matter.",
  },
  {
    icon: Handshake,
    title: "Terms are negotiable",
    text: "The farmer's ask is a starting point, not a fixed price. Investors can change amount, return and duration.",
  },
  {
    icon: LockKeyhole,
    title: "Escrow by design",
    text: "Funds in negotiation are held separately from spendable balances and are visible in analytics.",
  },
  {
    icon: ShieldCheck,
    title: "Verified participants",
    text: "KYC, bank details and identity checks build trust before any money changes hands.",
  },
  {
    icon: TrendingUp,
    title: "Real portfolio control",
    text: "Track funded opportunities, incoming offers, and exactly who invested how much, all in one place.",
  },
  {
    icon: Banknote,
    title: "Sandbox payments",
    text: "Paystack sandbox makes it easy to demonstrate deposits and payouts end to end without real money.",
  },
];

const testimonials = [
  {
    quote:
      "I used to chase investors one by one. On Clover I list once and negotiate terms with people who actually want to back my farm.",
    name: "Ada Okafor",
    role: "Farmer · Kaduna",
    initials: "AO",
  },
  {
    quote:
      "Being able to counter an offer with a message changes everything. I can agree on terms I'm comfortable with before committing capital.",
    name: "Tunde Adeyemi",
    role: "Investor · Lagos",
    initials: "TA",
  },
  {
    quote:
      "When I rejected an offer the funds went straight back to my available balance. That control is why I trust the platform.",
    name: "Ngozi Eze",
    role: "Investor · Abuja",
    initials: "NE",
  },
];

function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <Reveal className="max-w-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">{eyebrow}</p>
      <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">{text}</p>
    </Reveal>
  );
}

function Landing({ stats, listings }: { stats: Stats; listings: FeedListing[] }) {
  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PublicHeader />

      <main className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        {/* Hero */}
        <section className="grid gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
          <Reveal className="space-y-7">
            <Badge variant="outline" className="gap-2 bg-white/40">
              <span className="size-1.5 rounded-full bg-black" />
              Offchain P2P investment for small agriculture
            </Badge>
            <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Small farms. Real capital. Terms both sides agree on.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
              Clover connects agro businesses with investors. Send an offer, negotiate the terms in
              one thread, and keep every naira visible until the deal is done.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/signup">Start investing <ArrowRight /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="bg-white/40">
                <Link href="/listings">Explore opportunities</Link>
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {["No listing fee", "Escrow protected", "Negotiate your terms"].map((item) => (
                <span key={item} className="flex items-center gap-2">
                  <Check className="size-4 text-foreground" /> {item}
                </span>
              ))}
            </div>
          </Reveal>

          <Reveal delay={160} className="relative">
            <div className="relative mx-auto max-w-md space-y-4">
              <div className="rounded-2xl border border-black/15 bg-white/50 p-6 shadow-sm backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                      Live negotiation
                    </p>
                    <p className="mt-1 font-semibold">Maize expansion · Kaduna</p>
                  </div>
                  <Badge variant="warning">Countered</Badge>
                </div>
                <div className="mt-5 flex items-end justify-between">
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">₦450,000</p>
                    <p className="text-xs text-muted-foreground">Investor offer · 14% equity</p>
                  </div>
                  <span className="text-sm font-medium">18 months</span>
                </div>
                <div className="mt-5 space-y-2 border-t border-black/10 pt-4 text-sm">
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Investor:</span> I can do ₦450k at 14% if the first harvest is ring-fenced.
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Farmer:</span> Agree on equity, can we keep 18 months?
                  </p>
                </div>
              </div>

              <div className="ml-auto flex max-w-xs items-center gap-3 rounded-xl border border-black bg-black px-5 py-4 text-white shadow-lg">
                <LockKeyhole className="size-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">₦450,000 in escrow</p>
                  <p className="text-xs text-white/70">Returned if the farmer rejects</p>
                </div>
              </div>
              <div className="mr-auto flex max-w-xs items-center gap-3 rounded-xl border border-black/15 bg-white/60 px-5 py-4">
                <Users className="size-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">4 verified users</p>
                  <p className="text-xs text-muted-foreground">Demo accounts ready to test</p>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Live counters */}
        <section className="border-y border-black/15 py-10">
          <div className="grid grid-cols-2 gap-y-8 lg:grid-cols-4">
            {[
              { label: "Registered users", value: stats.users, prefix: "", suffix: "+", compact: true },
              { label: "Transaction volume", value: stats.volume, prefix: "₦", suffix: "", compact: true },
              { label: "Active opportunities", value: stats.opportunities, prefix: "", suffix: "", compact: true },
              { label: "Capital invested", value: stats.funded, prefix: "₦", suffix: "", compact: true },
            ].map((item, index) => (
              <Reveal key={item.label} delay={index * 90} className="text-center lg:text-left">
                <p className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  <CountUp value={item.value} prefix={item.prefix} suffix={item.suffix} compact={item.compact} />
                </p>
                <p className="mt-1 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  {item.label}
                </p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="space-y-10 py-20">
          <SectionHeading
            eyebrow="How it works"
            title="From listing to agreement in four clear steps"
            text="Every offer is a proposal. Nothing moves to the farmer without a decision, and nothing is lost if the answer is no."
          />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.number} delay={index * 100}>
                  <div className="h-full rounded-xl border border-black/15 bg-white/45 p-6 backdrop-blur-sm">
                    <div className="flex items-center justify-between">
                      <span className="flex size-11 items-center justify-center rounded-lg bg-black text-white">
                        <Icon className="size-5" />
                      </span>
                      <span className="text-xs font-semibold tracking-widest text-muted-foreground">
                        {step.number}
                      </span>
                    </div>
                    <h3 className="mt-6 font-semibold leading-snug">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* Why Clover */}
        <section className="space-y-10 border-t border-black/15 py-20">
          <SectionHeading
            eyebrow="Why Clover"
            title="Built for trust, not just transactions"
            text="The platform keeps control with the people who put their money and their reputation into every deal."
          />
          <div className="grid gap-px overflow-hidden rounded-xl border border-black/15 bg-black/10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <Reveal key={feature.title} delay={index * 70} className="bg-white/45 p-6 backdrop-blur-sm">
                  <Icon className="size-5" />
                  <h3 className="mt-5 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.text}</p>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* Two audiences */}
        <section className="grid gap-6 border-t border-black/15 py-20 lg:grid-cols-2">
          {[
            {
              icon: Sprout,
              eyebrow: "For farmers",
              title: "Raise capital without losing control",
              points: [
                "List your farm in minutes",
                "See every offer and who made it",
                "Counter, accept or reject with one message",
              ],
              action: "Post an opportunity",
              href: "/signup",
            },
            {
              icon: TrendingUp,
              eyebrow: "For investors",
              title: "Back real farms on your own terms",
              points: [
                "Discover verified agro opportunities",
                "Change the asking terms before you commit",
                "Get your money back instantly on rejection",
              ],
              action: "Start investing",
              href: "/signup",
            },
          ].map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.eyebrow} delay={index * 120}>
                <div className="h-full rounded-2xl border border-black/15 bg-white/45 p-8 backdrop-blur-sm">
                  <Icon className="size-6" />
                  <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    {item.eyebrow}
                  </p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight">{item.title}</h3>
                  <ul className="mt-6 space-y-3 text-sm">
                    {item.points.map((point) => (
                      <li key={point} className="flex items-start gap-3">
                        <Check className="mt-0.5 size-4 shrink-0" />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <Button asChild variant="outline" className="mt-8 bg-white/50">
                    <Link href={item.href}>{item.action} <ArrowUpRight /></Link>
                  </Button>
                </div>
              </Reveal>
            );
          })}
        </section>

        {/* Live opportunities preview */}
        {listings.length > 0 ? (
          <section className="border-t border-black/15 py-20">
            <OpportunitiesFeed listings={listings} heading="Fresh opportunities" description="A preview of what investors are backing right now." />
          </section>
        ) : null}

        {/* Testimonials */}
        <section className="space-y-10 border-t border-black/15 py-20">
          <SectionHeading
            eyebrow="Testimonials"
            title="Trusted by the people who use it"
            text="Real conversations, real terms, and money that only moves when everyone agrees."
          />
          <div className="grid gap-5 lg:grid-cols-3">
            {testimonials.map((item, index) => (
              <Reveal key={item.name} delay={index * 110}>
                <figure className="flex h-full flex-col rounded-xl border border-black/15 bg-white/45 p-6 backdrop-blur-sm">
                  <Quote className="size-6" />
                  <blockquote className="mt-5 flex-1 text-sm leading-relaxed">“{item.quote}”</blockquote>
                  <figcaption className="mt-6 flex items-center gap-3 border-t border-black/10 pt-4">
                    <span className="flex size-9 items-center justify-center rounded-full bg-black text-xs font-semibold text-white">
                      {item.initials}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.role}</p>
                    </div>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </section>

        {/* CTA */}
        <Reveal className="py-20">
          <div className="rounded-2xl border border-black bg-black px-6 py-16 text-center text-white">
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Ready to grow something together?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/70">
              Join as a farmer looking for investment or an investor looking for opportunities. Set up
              your verified profile in a few minutes.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" variant="secondary">
                <Link href="/signup">Create an account <ArrowRight /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white hover:text-black">
                <Link href="/signin">Sign in</Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </main>

      {/* Corporate footer */}
      <footer className="border-t-2 border-black">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <Link href="/" className="inline-flex items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/clover.png" alt="clover" className="h-9 w-auto brightness-0" />
              </Link>
              <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted-foreground">
                Clover is an offchain peer-to-peer investment platform connecting small agro
                businesses with investors who want transparent, negotiable deals.
              </p>
            </div>
            {[
              { title: "Platform", links: ["Opportunities", "How it works", "For farmers", "For investors"] },
              { title: "Company", links: ["About Clover", "Trust & safety", "Contact", "Careers"] },
              { title: "Support", links: ["Help centre", "Disputes", "KYC verification", "Paystack guide"] },
            ].map((column) => (
              <div key={column.title}>
                <p className="text-xs font-semibold uppercase tracking-widest">{column.title}</p>
                <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
                  {column.links.map((link) => (
                    <li key={link}>
                      <Link href="/listings" className="transition-colors hover:text-foreground">
                        {link}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-black/15 pt-6 text-xs text-muted-foreground">
            <p>© {new Date().getFullYear()} Clover. All rights reserved.</p>
            <div className="flex flex-wrap gap-5">
              <Link href="/" className="hover:text-foreground">Privacy</Link>
              <Link href="/" className="hover:text-foreground">Terms</Link>
              <Link href="/" className="hover:text-foreground">Cookies</Link>
              <span>Test platform · Paystack sandbox</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default async function HomePage() {
  const profile = await getProfile().catch(() => null);
  const [listings, stats] = await Promise.all([loadListings(), loadStats()]);

  if (profile) {
    const walletResult = await (createClient() as unknown as SupabaseClient)
      .from("wallets")
      .select("balance")
      .eq("user_id", profile.id)
      .maybeSingle();
    const balance = Number((walletResult.data as { balance?: number } | null)?.balance ?? 0);

    return (
      <AppShell profile={profile} balance={balance}>
        <div className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Welcome back
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Grow together. Prosper together.
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Fund an opportunity, send an offer with your own terms, and negotiate directly with
                the farmer.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="flex items-center gap-2 rounded-full border border-black bg-white/40 px-3 py-1.5 text-xs font-medium">
                <ShieldCheck className="size-3.5" /> Escrow protected
              </span>
              <span className="flex items-center gap-2 rounded-full border border-black bg-white/40 px-3 py-1.5 text-xs font-medium">
                <Handshake className="size-3.5" /> Negotiable terms
              </span>
            </div>
          </div>
          <OpportunitiesFeed listings={listings} />
        </div>
      </AppShell>
    );
  }

  return <Landing stats={stats} listings={listings} />;
}
