"use client";

import Link from "next/link";
import { ArrowUpRight, Sprout, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInView } from "./use-in-view";

const AUDIENCES = [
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
    href: "/for-farmers",
    from: "-translate-x-8",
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
    href: "/for-investors",
    from: "translate-x-8",
  },
];

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Two open columns split by a hairline that draws itself downward. Each side
 * slides in from its own edge, then its points tick in one by one.
 */
export function AudienceSplit() {
  const { ref, inView } = useInView<HTMLDivElement>(0.2);

  return (
    <div ref={ref} className="relative grid gap-16 lg:grid-cols-2 lg:gap-0">
      {/* Center divider (desktop) */}
      <span aria-hidden className="absolute inset-y-0 left-1/2 hidden w-px bg-black/10 lg:block">
        <span
          className={cn(
            "absolute inset-0 origin-top bg-gradient-to-b from-emerald-500 via-emerald-300 to-transparent motion-reduce:transition-none",
            inView ? "scale-y-100" : "scale-y-0"
          )}
          style={{
            transitionProperty: "transform",
            transitionDuration: "1600ms",
            transitionTimingFunction: "cubic-bezier(0.65, 0, 0.35, 1)",
          }}
        />
      </span>

      {AUDIENCES.map((audience, side) => {
        const Icon = audience.icon;
        const base = side * 160;
        return (
          <div
            key={audience.eyebrow}
            className={cn(
              "transition-[transform,opacity,filter] duration-[1000ms] motion-reduce:transition-none",
              side === 0 ? "lg:pr-16" : "lg:pl-16",
              inView ? "translate-x-0 opacity-100 blur-0" : `${audience.from} opacity-0 blur-[6px]`
            )}
            style={{ transitionDelay: `${base}ms`, transitionTimingFunction: EASE }}
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full border border-black/80">
                <Icon className="size-[18px]" />
              </span>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">
                {audience.eyebrow}
              </p>
            </div>

            <h3 className="mt-6 max-w-md text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              {audience.title}
            </h3>

            <ul className="mt-8 space-y-4">
              {audience.points.map((point, index) => (
                <li
                  key={point}
                  className={cn(
                    "flex items-center gap-4 text-[15px] transition-[transform,opacity] duration-700 motion-reduce:transition-none",
                    inView ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                  )}
                  style={{
                    transitionDelay: `${base + 450 + index * 160}ms`,
                    transitionTimingFunction: EASE,
                  }}
                >
                  <span className="relative flex size-5 shrink-0 items-center justify-center rounded-full border border-emerald-600/50">
                    <span
                      className={cn(
                        "size-2 rounded-full bg-emerald-600 transition-transform duration-500 motion-reduce:transition-none",
                        inView ? "scale-100" : "scale-0"
                      )}
                      style={{ transitionDelay: `${base + 700 + index * 160}ms`, transitionTimingFunction: EASE }}
                    />
                  </span>
                  {point}
                </li>
              ))}
            </ul>

            <Link
              href={audience.href}
              className="group mt-10 inline-flex items-center gap-3 text-sm font-semibold"
            >
              <span className="relative">
                {audience.action}
                <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-black transition-transform duration-500 group-hover:scale-x-100" />
              </span>
              <span className="flex size-9 items-center justify-center rounded-full border border-black/80 transition-all duration-300 group-hover:rotate-45 group-hover:bg-black group-hover:text-white">
                <ArrowUpRight className="size-4" />
              </span>
            </Link>
          </div>
        );
      })}
    </div>
  );
}
