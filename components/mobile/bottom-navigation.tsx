"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Handshake,
  Heart,
  Home,
  LifeBuoy,
  Scale,
  Sprout,
  UserRound,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

const TABS: Tab[] = [
  { href: "/", label: "Home", icon: Home, match: (path) => path === "/" || path.startsWith("/dashboard") },
  { href: "/listings", label: "Invest", icon: Sprout, match: (path) => path.startsWith("/listings") || path.startsWith("/invest") },
  { href: "/portfolio", label: "Portfolio", icon: BarChart3, match: (path) => path.startsWith("/portfolio") },
];

const MORE_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/offers", label: "Offers", icon: Handshake },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/disbursements", label: "Voting", icon: Vote },
  { href: "/disputes", label: "Disputes", icon: Scale },
  { href: "/help", label: "Help centre", icon: LifeBuoy },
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

const MORE_PATHS = ["/profile", "/offers", "/wishlist", "/disbursements", "/disputes", "/help", "/investments", "/my-listings"];

export function BottomNavigation() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = React.useState(false);

  React.useEffect(() => setMoreOpen(false), [pathname]);

  const moreActive = moreOpen || MORE_PATHS.some((path) => pathname.startsWith(path));

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-between rounded-full bg-white/85 px-3 py-2.5 shadow-[0_10px_40px_rgba(15,60,35,0.16)] ring-1 ring-black/5 backdrop-blur-xl">
          {TABS.map((tab) => {
            const active = tab.match(pathname);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 rounded-full py-1 text-[13px] font-medium transition-colors duration-300",
                  active ? "text-emerald-600" : "text-neutral-400 hover:text-neutral-600"
                )}
              >
                <Icon
                  className={cn(
                    "size-7 transition-transform duration-300 group-active:scale-90",
                    active && "scale-105 fill-emerald-500/25"
                  )}
                  strokeWidth={active ? 2.4 : 2.2}
                />
                <span>{tab.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              "group flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 rounded-full py-1 text-[13px] font-medium transition-colors duration-300",
              moreActive ? "text-emerald-600" : "text-neutral-400 hover:text-neutral-600"
            )}
          >
            <DotsGlyph className="size-7 transition-transform duration-300 group-active:scale-90" />
            <span>More</span>
          </button>
        </div>
      </nav>

      <Dialog
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title="More"
        description="Everything else in your Clover account."
      >
        <div className="grid grid-cols-3 gap-3">
          {MORE_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="flex flex-col items-center gap-2 rounded-2xl border border-black/5 bg-white/70 px-2 py-4 text-center text-xs font-medium transition-colors hover:bg-white"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700">
                  <Icon className="size-5" />
                </span>
                {link.label}
              </Link>
            );
          })}
        </div>
      </Dialog>
    </>
  );
}
