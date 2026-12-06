"use client";

import { Landmark, MessageSquareText, Sprout, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInView } from "./use-in-view";

const STEPS = [
  {
    number: "01",
    icon: Sprout,
    title: "A farmer lists an opportunity",
    text: "Crop, livestock or agro-processing, with the amount needed, equity or fixed gain, and a clear timeline.",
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

const STEP_MS = 520;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * A growing vine: each step's node blooms in turn and a green stem draws itself
 * toward the next one. Sits directly on the page background, no cards.
 */
export function ProcessSteps() {
  const { ref, inView } = useInView<HTMLOListElement>(0.25);

  return (
    <ol ref={ref} className="grid gap-0 md:grid-cols-4 md:gap-x-8">
      {STEPS.map((step, index) => {
        const Icon = step.icon;
        const isLast = index === STEPS.length - 1;
        const delay = index * STEP_MS;
        return (
          <li key={step.number} className="relative flex gap-5 pb-12 last:pb-0 md:block md:pb-0">
            {/* Stem to the next step */}
            {!isLast ? (
              <span
                aria-hidden
                className="absolute left-[1.35rem] top-[3.75rem] h-[calc(100%-3.75rem)] w-px bg-black/10 md:left-[3.5rem] md:top-[1.35rem] md:h-px md:w-[calc(100%-2.25rem)]"
              >
                <span
                  className={cn(
                    "absolute inset-0 origin-top bg-gradient-to-b from-emerald-500 to-emerald-300 md:origin-left md:bg-gradient-to-r motion-reduce:transition-none",
                    inView ? "scale-100" : "scale-0"
                  )}
                  style={{
                    transitionProperty: "transform",
                    transitionDuration: `${STEP_MS + 500}ms`,
                    transitionDelay: `${delay + 260}ms`,
                    transitionTimingFunction: "cubic-bezier(0.65, 0, 0.35, 1)",
                  }}
                />
              </span>
            ) : null}

            {/* Node */}
            <span
              className={cn(
                "relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full border border-black/80 text-black transition-[transform,opacity,background-color,color] duration-300 hover:bg-black hover:text-white motion-reduce:transition-none",
                inView ? "scale-100 opacity-100" : "scale-50 opacity-0"
              )}
              style={{
                transitionDuration: inView ? "700ms, 500ms, 300ms, 300ms" : undefined,
                transitionDelay: inView ? `${delay}ms, ${delay}ms, 0ms, 0ms` : undefined,
                transitionTimingFunction: EASE,
              }}
            >
              <Icon className="size-5" />
              {inView ? (
                <span
                  aria-hidden
                  className="node-pulse absolute inset-0 rounded-full"
                  style={{ animationDelay: `${delay + 350}ms` }}
                />
              ) : null}
            </span>

            {/* Copy */}
            <div
              className={cn(
                "min-w-0 transition-[transform,opacity,filter] duration-[900ms] md:mt-6 motion-reduce:transition-none",
                inView ? "translate-y-0 opacity-100 blur-0" : "translate-y-5 opacity-0 blur-[6px]"
              )}
              style={{ transitionDelay: `${delay + 150}ms`, transitionTimingFunction: EASE }}
            >
              <p className="text-xs font-semibold tracking-[0.25em] text-emerald-700">{step.number}</p>
              <h3 className="mt-2 font-semibold leading-snug">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
