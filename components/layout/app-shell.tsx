"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sprout,
  Wallet,
  TrendingUp,
  Vote,
  Scale,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ChevronDown,
  CircleHelp,
  Search,
  Plus,
  BriefcaseBusiness,
  Landmark,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  { href: "/my-listings", label: "My opportunities", icon: Sprout },
  { href: "/disbursements", label: "Funding requests", icon: Vote },
  { href: "/listings", label: "Explore", icon: Search },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/disputes", label: "Disputes", icon: Scale },
];

const investorNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/listings", label: "Opportunities", icon: Search },
  { href: "/portfolio", label: "Portfolio", icon: BriefcaseBusiness },
  { href: "/offers", label: "Offers", icon: Landmark },
  { href: "/investments", label: "My investments", icon: TrendingUp },
  { href: "/disbursements", label: "Voting", icon: Vote },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/disputes", label: "Disputes", icon: Scale },
];

const adminNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/admin", label: "Admin home", icon: ShieldCheck },
  { href: "/admin/users", label: "Users & KYC", icon: CircleHelp },
  { href: "/admin/listings", label: "Listings", icon: Sprout },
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
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const nav =
    profile.role === "admin" ? adminNav : profile.role === "farmer" ? farmerNav : investorNav;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/signin");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-transparent">
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-black bg-transparent transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-6">
          <Link href="/" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/clover.png" alt="clover" className="h-8 w-auto brightness-0" />
          </Link>
          <button
            type="button"
            className="text-muted-foreground lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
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

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b-2 border-black bg-transparent px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="rounded-md p-2 text-muted-foreground hover:bg-secondary lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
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
            <Link
              href="/wallet?deposit=open"
              className="flex items-center gap-2 rounded-full border border-black bg-white/40 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black hover:text-white"
            >
              <Wallet className="size-3.5" />
              <span className="hidden tabular-nums sm:inline">{formatCurrency(balance)}</span>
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
                  <Link href="/wallet">
                    <Wallet /> Wallet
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

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
