"use client";

import { Banknote, BadgeCheck, Handshake, LockKeyhole, ShieldCheck, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInView } from "./use-in-view";

const FEATURES = [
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

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Open grid on the page background. Each item draws a green rule across its top
 * edge, then its icon and copy drift up out of a soft blur, staggered by position.
 */
export function FeatureGrid() {
  const { ref, inView } = useInView<HTMLDivElement>(0.15);

  return (
    <div ref={ref} className="grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
      {FEATURES.map((feature, index) => {
        const Icon = feature.icon;
        const delay = (index % 3) * 140 + Math.floor(index / 3) * 260;
        return (
          <div key={feature.title} className="group relative pt-7">
            <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-black/10">
              <span
                className={cn(
                  "absolute inset-0 origin-left bg-gradient-to-r from-emerald-600 via-emerald-400 to-transparent motion-reduce:transition-none",
                  inView ? "scale-x-100" : "scale-x-0"
                )}
                style={{
                  transitionProperty: "transform",
                  transitionDuration: "1300ms",
                  transitionDelay: `${delay}ms`,
                  transitionTimingFunction: "cubic-bezier(0.65, 0, 0.35, 1)",
                }}
              />
            </span>

            <div
              className={cn(
                "transition-[transform,opacity,filter] duration-[950ms] motion-reduce:transition-none",
                inView ? "translate-y-0 opacity-100 blur-0" : "translate-y-6 opacity-0 blur-[6px]"
              )}
              style={{ transitionDelay: `${delay + 200}ms`, transitionTimingFunction: EASE }}
            >
              <span className="flex size-10 items-center justify-center rounded-full border border-black/15 text-emerald-800 transition-all duration-500 group-hover:-translate-y-1 group-hover:border-emerald-600 group-hover:bg-emerald-500/10">
                <Icon className="size-[18px]" />
              </span>
              <h3 className="mt-5 font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.text}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
