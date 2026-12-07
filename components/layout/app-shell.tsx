"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  Sprout,
  Wallet,
  TrendingUp,
  Vote,
  Scale,
  ShieldCheck,
  LogOut,
  ChevronDown,
  CircleHelp,
  Search,
  Plus,
  BriefcaseBusiness,
  Landmark,
  Bell,
  UserRound,
  MessageSquare,
  CandlestickChart,
  FileText,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BottomNavigation } from "@/components/mobile/bottom-navigation";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { MessengerIcon } from "@/components/messages/messenger-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatCurrency } from "@/lib/utils";
import type { Profile } from "@/lib/types";

type NavItem = { href: string; label: string; icon: React.ElementType };

const farmerNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/portfolio", label: "Portfolio", icon: BriefcaseBusiness },
  { href: "/offers", label: "Offers", icon: Landmark },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/my-listings", label: "My opportunities", icon: Sprout },
  { href: "/disbursements", label: "Funding requests", icon: Vote },
  { href: "/listings", label: "Explore", icon: Search },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/trade", label: "Trade", icon: CandlestickChart },
  { href: "/companies", label: "My companies", icon: Building2 },
  { href: "/contracts", label: "Contracts", icon: FileText },
  { href: "/disputes", label: "Disputes", icon: Scale },
];

const investorNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/listings", label: "Opportunities", icon: Search },
  { href: "/portfolio", label: "Portfolio", icon: BriefcaseBusiness },
  { href: "/offers", label: "Offers", icon: Landmark },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/investments", label: "My investments", icon: TrendingUp },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/trade", label: "Trade", icon: CandlestickChart },
  { href: "/contracts", label: "Contracts", icon: FileText },
  { href: "/disbursements", label: "Voting", icon: Vote },
  { href: "/disputes", label: "Disputes", icon: Scale },
];

const adminNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/admin", label: "Admin home", icon: ShieldCheck },
  { href: "/admin/events", label: "Live events", icon: Vote },
  { href: "/admin/analytics", label: "Analytics", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users & KYC", icon: CircleHelp },
  { href: "/admin/listings", label: "Projects", icon: Sprout },
  { href: "/admin/reviews", label: "Reviews & risk", icon: Scale },
  { href: "/admin/simulation", label: "Bots & limits", icon: Landmark },
  { href: "/admin/investments", label: "Investments", icon: TrendingUp },
  { href: "/admin/disputes", label: "Disputes", icon: Scale },
  { href: "/offers", label: "All offers", icon: Landmark },
];

export function AppShell({
  profile,
  balance,
  children,
}: {
  profile: Profile;
  balance: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = React.useState(0);

  // The bell shows a dot while there are unread notifications; the list lives on its own page.
  React.useEffect(() => {
    let cancelled = false;
    async function loadUnread() {
      try {
        const supabase = createClient() as unknown as SupabaseClient;
        const { count } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", profile.id)
          .eq("read", false);
        if (!cancelled) setUnreadCount(count ?? 0);
      } catch {
        if (!cancelled) setUnreadCount(0);
      }
    }
    void loadUnread();
    return () => {
      cancelled = true;
    };
  }, [profile.id, pathname]);

  const nav =
    profile.role === "admin" ? adminNav : profile.role === "farmer" ? farmerNav : investorNav;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/signin");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-transparent">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-black bg-transparent lg:flex">
        <div className="flex h-16 items-center justify-between border-b px-6">
          <Link href="/" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/clover.png" alt="clover" className="h-8 w-auto brightness-0" />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Workspace
          </p>
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t p-4">
          <div className="rounded-md border border-black bg-white/30 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Landmark className="size-3.5" />
              Funds in escrow
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Invested funds are only released after the parties agree on terms.
            </p>
          </div>
        </div>
      </aside>

      <header className="header-blend fixed inset-x-0 top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between px-4 pt-[env(safe-area-inset-top)] lg:hidden">
        <Link href="/" aria-label="Clover home" className="flex items-center">
          <CloverLogo height={32} />
        </Link>
        <div className="flex items-center gap-1">
          {profile.role !== "admin" ? <MessengerIcon userId={profile.id} /> : null}
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5"
          >
            <Bell className="size-5" />
            {unreadCount > 0 ? (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            ) : null}
          </Link>
          <Link
            href="/profile"
            aria-label="Your profile"
            className="rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5"
          >
            <UserRound className="size-5" />
          </Link>
        </div>
      </header>

      {/* The headers are fixed, so they stay put on every page. These spacers keep the content below them. */}
      <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-top))] lg:hidden" />
      <div className="lg:pl-64">
        <div aria-hidden className="h-16 max-lg:hidden" />
        <header className="header-blend fixed left-64 right-0 top-0 z-30 flex h-16 items-center justify-between gap-4 px-4 sm:px-6 max-lg:hidden">
          <div className="flex items-center gap-4">
            <Link href="/" className="hidden shrink-0 items-center lg:flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/clover.png" alt="clover" className="h-7 w-auto brightness-0" />
            </Link>
            <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
              <span>/</span>
              <span className="font-medium capitalize text-foreground">
                {pathname.split("/").filter(Boolean)[0]?.replace(/-/g, " ") ?? "home"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/portfolio">Portfolio</Link>
            </Button>
            {profile.role !== "admin" ? <MessengerIcon userId={profile.id} /> : null}
            <Link
              href="/notifications"
              aria-label="Notifications"
              className="relative rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5"
            >
              <Bell className="size-5" />
              {unreadCount > 0 ? (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
              ) : null}
            </Link>
            <Link
              href="/portfolio/deposit"
              className="flex items-center gap-2 rounded-full border border-black bg-white/40 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black hover:text-white"
            >
              <Wallet className="size-3.5" />
              <span className="font-display hidden tabular-nums sm:inline">{formatCurrency(balance)}</span>
              <Plus className="size-4" />
              <span className="sr-only">Deposit funds</span>
            </Link>
            {profile.kyc_status !== "verified" ? (
              <Link href="/onboarding">
                <Badge variant="warning" className="hidden sm:inline-flex">
                  KYC {profile.kyc_status.replace(/_/g, " ")}
                </Badge>
              </Link>
            ) : (
              <Badge variant="success" className="hidden sm:inline-flex">
                Verified
              </Badge>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md p-1 pr-2 hover:bg-secondary"
                >
                  <Avatar name={profile.full_name} src={profile.avatar_url} />
                  <span className="hidden max-w-28 truncate text-sm font-medium sm:block">
                    {profile.full_name}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                <div className="px-2 py-2">
                  <p className="truncate text-sm font-medium">{profile.full_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
                  <p className="mt-1 text-[11px] capitalize text-muted-foreground">
                    {profile.role} account
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/portfolio">
                    <Wallet /> Portfolio
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/disputes">
                    <Scale /> Help & disputes
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={signOut} className="text-destructive focus:text-destructive">
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-8 lg:pt-8">{children}</main>
      </div>

      <BottomNavigation />

    </div>
  );
}
