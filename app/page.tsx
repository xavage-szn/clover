import { withVerifiedFirst } from "@/lib/verified";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowRight,
  Check,
  Handshake,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/layout/app-shell";
import { PublicHeader } from "@/components/layout/public-header";
import { OpportunitiesFeed, type FeedListing } from "@/components/listings/opportunities-feed";
import { AudienceSplit } from "@/components/landing/audience-split";
import { SiteFooter } from "@/components/layout/site-footer";
import { CountUp } from "@/components/landing/count-up";
import { FeatureGrid } from "@/components/landing/feature-grid";
import { NegotiationChat } from "@/components/landing/negotiation-chat";
import { ProcessSteps } from "@/components/landing/process-steps";
import { Reveal } from "@/components/landing/reveal";
import { TestimonialMarquee } from "@/components/landing/testimonial-marquee";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Listing, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type Stats = { users: number; volume: number; opportunities: number; funded: number };

/** Live platform totals. Every number comes from real activity, including the demo bots. */
async function loadStats(): Promise<Stats> {
  try {
    const db = createAdminClient() as unknown as SupabaseClient;
    const [users, listings, investments, funded] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }),
      db.from("listings").select("id", { count: "exact", head: true }).in("status", ["active", "in_progress", "matured"]),
      db.from("investments").select("amount").neq("status", "cancelled").limit(5000),
      db.from("listings").select("amount_raised").in("status", ["in_progress", "matured"]).limit(5000),
    ]);
    const sum = (rows: { amount?: number; amount_raised?: number }[] | null, key: "amount" | "amount_raised") =>
      (rows ?? []).reduce((total, row) => total + Number(row[key] ?? 0), 0);
    return {
      users: users.count ?? 0,
      volume: sum(investments.data as { amount: number }[] | null, "amount"),
      opportunities: listings.count ?? 0,
      funded: sum(funded.data as { amount_raised: number }[] | null, "amount_raised"),
    };
  } catch {
    return { users: 0, volume: 0, opportunities: 0, funded: 0 };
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
  const ranked = await withVerifiedFirst(listings);
  return ranked.map((listing) => ({ ...listing, farmer: farmerMap.get(listing.farmer_id) ?? null }));
}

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
    <div className="min-h-dvh bg-transparent text-foreground">
      <PublicHeader />

      <main className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        {/* Hero */}
        <section className="grid gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
          <Reveal className="space-y-7">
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
            <NegotiationChat />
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
        <section id="how-it-works" className="scroll-mt-24 space-y-10 py-20">
          <SectionHeading
            eyebrow="How it works"
            title="From listing to agreement in four clear steps"
            text="Every offer is a proposal. Nothing moves to the farmer without a decision, and nothing is lost if the answer is no."
          />
          <ProcessSteps />
        </section>

        {/* Why Clover */}
        <section className="space-y-12 py-20">
          <SectionHeading
            eyebrow="Why Clover"
            title="Built for trust, not just transactions"
            text="The platform keeps control with the people who put their money and their reputation into every deal."
          />
          <FeatureGrid />
        </section>

        {/* Two audiences */}
        <section className="border-t border-black/10 py-24">
          <AudienceSplit />
        </section>

        {/* Live opportunities preview */}
        {listings.length > 0 ? (
          <section className="border-t border-black/15 py-20">
            <OpportunitiesFeed listings={listings} heading="Fresh opportunities" description="A preview of what investors are backing right now." />
          </section>
        ) : null}

        {/* Testimonials */}
        <section className="space-y-12 border-t border-black/15 py-20">
          <SectionHeading
            eyebrow="Testimonials"
            title="Trusted by the people who use it"
            text="Real conversations, real terms, and money that only moves when everyone agrees."
          />
          <TestimonialMarquee />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

export default async function HomePage() {
  const profile = await getProfile().catch(() => null);
  const listings = await loadListings();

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

  return <Landing stats={await loadStats()} listings={listings} />;
}
