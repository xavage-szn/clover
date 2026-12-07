"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Sprout, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

const TABS: Tab[] = [
  { href: "/dashboard", label: "Home", icon: Home, match: (path) => path === "/" || path.startsWith("/dashboard") },
  { href: "/listings", label: "Invest", icon: Sprout, match: (path) => path.startsWith("/listings") || path.startsWith("/invest") },
  { href: "/portfolio", label: "Portfolio", icon: BarChart3, match: (path) => path.startsWith("/portfolio") },
];

/** Four filled dots, the "More" glyph. */
function DotsGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <circle cx="7" cy="7" r="3.4" />
      <circle cx="17" cy="7" r="3.4" />
      <circle cx="7" cy="17" r="3.4" />
      <circle cx="17" cy="17" r="3.4" />
    </svg>
  );
}

const MORE_PATHS = ["/more", "/notifications", "/profile", "/offers", "/messages", "/wishlist", "/disbursements", "/disputes", "/help", "/investments", "/my-listings", "/loans", "/trade", "/companies", "/contracts"];

export function BottomNavigation() {
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const moreActive = MORE_PATHS.some((path) => pathname.startsWith(path));

  const itemClass = (active: boolean) =>
    cn(
      "group flex min-w-[3.25rem] flex-1 flex-col items-center gap-0.5 rounded-full py-0.5 text-[10px] font-medium transition-colors duration-300",
      active ? "text-emerald-600" : "text-neutral-400 hover:text-neutral-600"
    );

  // Rendered straight into the page body, outside every animated wrapper, so it never moves with the content.
  if (!mounted) return null;

  return createPortal(
    <nav
      aria-label="Mobile navigation"
      style={{ transform: "translateZ(0)" }}
      className="fixed inset-x-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden"
    >
      <div className="mx-auto flex max-w-[17rem] items-center justify-between rounded-full bg-white/85 px-2 py-1.5 shadow-[0_8px_28px_rgba(15,60,35,0.14)] ring-1 ring-black/5 backdrop-blur-xl">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          const Icon = tab.icon;
          return (
            <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
              <Icon
                className={cn(
                  "size-[18px] transition-transform duration-300 group-active:scale-90",
                  active && "scale-105 fill-emerald-500/25"
                )}
                strokeWidth={active ? 2.4 : 2.2}
              />
              <span>{tab.label}</span>
            </Link>
          );
        })}

        <Link href="/more" aria-current={moreActive ? "page" : undefined} className={itemClass(moreActive)}>
          <DotsGlyph className="size-[18px] transition-transform duration-300 group-active:scale-90" />
          <span>More</span>
        </Link>
      </div>
    </nav>,
    document.body
  );
}
