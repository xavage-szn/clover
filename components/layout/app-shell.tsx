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
  CheckCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { BottomNavigation } from "@/components/mobile/bottom-navigation";
import { CloverLogo } from "@/components/mobile/clover-logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { Notification as AppNotification, Profile } from "@/lib/types";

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
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    async function loadNotifications() {
      setNotificationsLoading(true);
      try {
        const supabase = createClient() as unknown as SupabaseClient;
        const { data } = await supabase
          .from("notifications")
          .select("*")
          .eq("user_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(6);
        if (!cancelled) setNotifications((data ?? []) as AppNotification[]);
      } catch {
        if (!cancelled) setNotifications([]);
      } finally {
        if (!cancelled) setNotificationsLoading(false);
      }
    }
    void loadNotifications();
    return () => {
      cancelled = true;
    };
  }, [profile.id, notificationsOpen]);

  async function markAllRead() {
    const supabase = createClient() as unknown as SupabaseClient;
    const { error } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", profile.id)
      .eq("read", false);
    if (!error) {
      setNotifications((current) => current.map((item) => ({ ...item, read: true })));
    }
  }

  const nav =
    profile.role === "admin" ? adminNav : profile.role === "farmer" ? farmerNav : investorNav;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/signin");
    router.refresh();
  }

  const unreadCount = notifications.filter((item) => !item.read).length;

  return (
    <div className="min-h-screen bg-transparent">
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

      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-black/10 bg-white/70 px-4 backdrop-blur-md lg:hidden">
        <Link href="/" aria-label="Clover home" className="flex items-center">
          <CloverLogo height={32} />
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label="Notifications"
            className="relative rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5"
          >
            <Bell className="size-5" />
            {unreadCount > 0 ? (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            ) : null}
          </button>
          <Link
            href="/profile"
            aria-label="Your profile"
            className="rounded-full p-2 text-foreground/75 transition-colors hover:bg-black/5"
          >
            <UserRound className="size-5" />
          </Link>
        </div>
      </header>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-black/10 bg-transparent px-4 sm:px-6 lg:border-b-2 lg:border-black">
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

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-8 lg:pt-8">{children}</main>
      </div>

      <BottomNavigation />

      <Dialog
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        title="Notifications"
        description="The latest activity on your Clover account."
      >
        <div className="space-y-2">
          {notificationsLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading notifications…</p>
          ) : notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              You&apos;re all caught up. New activity will appear here.
            </p>
          ) : (
            notifications.map((item) => {
              const content = (
                <>
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {formatDate(item.created_at)}
                    </span>
                  </span>
                </>
              );
              return item.href ? (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setNotificationsOpen(false)}
                  className="flex gap-3 rounded-xl border border-black/5 bg-white/60 p-3 transition-colors hover:bg-white"
                >
                  {content}
                </Link>
              ) : (
                <div key={item.id} className="flex gap-3 rounded-xl border border-black/5 bg-white/60 p-3">
                  {content}
                </div>
              );
            })
          )}
        </div>
        {notifications.some((item) => !item.read) ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <CheckCheck className="size-4" /> Mark all as read
          </button>
        ) : null}
      </Dialog>
    </div>
  );
}
