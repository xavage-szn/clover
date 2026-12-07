"use client";

import * as React from "react";
import Link from "next/link";
import { BarChart3, MessageCircle, Scale, Star, Users, type LucideIcon } from "lucide-react";

type Action = { href: string; label: string; icon: LucideIcon };

/**
 * The portfolio shortcuts on one line. Swipe either way and the row loops without end,
 * fading into the background at both edges.
 */
export function ActionMarquee({ isFarmer }: { isFarmer: boolean }) {
  const actions: Action[] = [
    { href: "/messages", label: "Messenger", icon: MessageCircle },
    { href: "/portfolio/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/portfolio/investors", label: isFarmer ? "Investors" : "Investments", icon: Users },
    { href: "/disputes", label: "Disputes", icon: Scale },
    { href: "/portfolio/reviews", label: "Reviews", icon: Star },
  ];

  const scroller = React.useRef<HTMLDivElement>(null);

  // Three copies sit side by side. Start on the middle one and, whenever you drift into
  // the first or last, jump by exactly one copy, so the row never ends.
  React.useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const setWidth = node.scrollWidth / 3;
    node.scrollLeft = setWidth;
    let frame = 0;
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!node) return;
        const width = node.scrollWidth / 3;
        if (node.scrollLeft < width * 0.5) node.scrollLeft += width;
        else if (node.scrollLeft > width * 1.5) node.scrollLeft -= width;
      });
    }
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      node.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <nav
      aria-label="Portfolio shortcuts"
      className="[mask-image:linear-gradient(to_right,transparent,black_16%,black_84%,transparent)] [-webkit-mask-image:linear-gradient(to_right,transparent,black_16%,black_84%,transparent)]"
    >
      <div
        ref={scroller}
        className="flex gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[0, 1, 2].map((copy) =>
          actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={`${copy}-${action.label}`}
                href={action.href}
                aria-hidden={copy !== 1 ? true : undefined}
                tabIndex={copy !== 1 ? -1 : undefined}
                className="group flex w-[5.1rem] shrink-0 flex-col items-center gap-1.5 p-1 text-center transition-transform active:scale-95"
              >
                <span className="flex size-10 items-center justify-center text-emerald-800 transition-colors group-hover:text-emerald-600">
                  <Icon className="size-[1.6rem]" strokeWidth={1.7} />
                </span>
                <span className="text-[10px] font-medium leading-tight text-foreground">{action.label}</span>
              </Link>
            );
          })
        )}
      </div>
    </nav>
  );
}
