"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Sprout, Heart, Wallet, User } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/invest", label: "Invest", icon: Sprout },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/profile", label: "Profile", icon: User },
];

export function BottomNavigation() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-brand px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgba(6,78,34,0.25)] lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex max-w-md items-center justify-around">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex min-w-16 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[10px] font-medium transition-colors",
                active ? "text-white" : "text-white/60"
              )}
            >
              {active ? (
                <span className="absolute -top-2 h-1 w-8 rounded-full bg-emerald-300/90 shadow-[0_0_12px_rgba(110,231,183,0.8)]" />
              ) : null}
              <Icon className={cn("size-5", active && "drop-shadow-[0_2px_6px_rgba(0,0,0,0.25)]")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
