import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  CandlestickChart,
  FileText,
  Handshake,
  Landmark,
  MessageSquare,
  Heart,
  LifeBuoy,
  Scale,
  Sprout,
  TrendingUp,
  UserRound,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { SignOutButton } from "@/components/mobile/sign-out-button";
import { getProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "More" };

type Item = { href: string; label: string; icon: LucideIcon };

export default async function MorePage() {
  const profile = await getProfile().catch(() => null);
  const isFarmer = profile?.role === "farmer";

  const items: Item[] = [
    { href: "/profile", label: "Profile", icon: UserRound },
    { href: "/messages", label: "Messages", icon: MessageSquare },
    { href: "/offers", label: "Offers", icon: Handshake },
    isFarmer
      ? { href: "/my-listings", label: "My opportunities", icon: Sprout }
      : { href: "/investments", label: "My investments", icon: TrendingUp },
    { href: "/loans", label: "Loans", icon: Landmark },
    { href: "/trade", label: "Trade", icon: CandlestickChart },
    ...(isFarmer ? [{ href: "/companies", label: "My companies", icon: Building2 }] : []),
    { href: "/contracts", label: "Contracts", icon: FileText },
    { href: "/wishlist", label: "Wishlist", icon: Heart },
    { href: "/disbursements", label: isFarmer ? "Funding requests" : "Voting", icon: Vote },
    { href: "/disputes", label: "Disputes", icon: Scale },
    { href: "/help", label: "Help centre", icon: LifeBuoy },
  ];

  return (
    <div className="mx-auto w-full max-w-md pb-4">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Menu</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">More</h1>
        {profile ? (
          <p className="mt-1 truncate text-sm text-muted-foreground">{profile.full_name}</p>
        ) : null}
      </header>

      {/* Icons sit directly on the background, separated only by hairlines */}
      <nav
        aria-label="More"
        className="mt-8 grid grid-cols-3 border-y border-black/10 [&>*]:border-black/10 [&>*:not(:nth-child(3n+1))]:border-l [&>*:nth-child(n+4)]:border-t"
      >
        {items.map((item, index) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{ animationDelay: `${index * 55}ms` }}
              className="animate-fade-up group flex flex-col items-center gap-3 px-2 py-8 text-center text-sm font-medium transition-colors hover:bg-white/30"
            >
              <Icon
                className="size-8 text-emerald-700 transition-transform duration-300 group-hover:-translate-y-1"
                strokeWidth={1.6}
              />
              {item.label}
            </Link>
          );
        })}
        <div style={{ animationDelay: `${items.length * 55}ms` }} className="animate-fade-up">
          <SignOutButton />
        </div>
      </nav>
    </div>
  );
}
