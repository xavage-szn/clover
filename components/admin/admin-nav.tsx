"use client";

import * as React from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Banknote,
  Bot,
  Building2,
  Coins,
  Grid2x2,
  LayoutDashboard,
  PieChart,
  Scale,
  Send,
  Sprout,
  Star,
  TrendingUp,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon };

/** Every section of the console. The desktop sidebar and the More page both list these. */
export const ADMIN_SECTIONS: Item[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/profile", label: "My profile and revenue", icon: Coins },
  { href: "/admin/send-funds", label: "Send funds", icon: Send },
  { href: "/admin/shares", label: "Shares we hold", icon: PieChart },
  { href: "/admin/companies", label: "Company approvals", icon: Building2 },
  { href: "/admin/listings", label: "Projects", icon: Sprout },
  { href: "/admin/users", label: "Users", icon: UsersRound },
  { href: "/admin/investments", label: "Investments", icon: TrendingUp },
  { href: "/admin/payouts", label: "Funding requests", icon: Banknote },
  { href: "/admin/disputes", label: "Disputes", icon: Scale },
  { href: "/admin/reviews", label: "Reviews and risk", icon: Star },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/events", label: "Live events", icon: Activity },
  { href: "/admin/simulation", label: "Bots and limits", icon: Bot },
];

const TABS: Item[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/companies", label: "Approvals", icon: Building2 },
  { href: "/admin/users", label: "Users", icon: UsersRound },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/more", label: "More", icon: Grid2x2 },
];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** The sidebar on large screens. */
export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col pt-20 lg:flex">
      <nav aria-label="Admin sections" className="flex-1 space-y-0.5 overflow-y-auto px-4 pb-6">
        {ADMIN_SECTIONS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 border-l-2 py-2.5 pl-3 text-sm font-medium transition-colors",
                active ? "border-emerald-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

/** The floating bottom bar on phones, like the one on the user side. */
export function AdminBottomNav() {
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <nav
      aria-label="Admin navigation"
      style={{ transform: "translateZ(0)" }}
      className="fixed inset-x-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden"
    >
      <div className="mx-auto flex max-w-[19rem] items-center justify-between rounded-full bg-white/85 px-2 py-1.5 shadow-[0_8px_28px_rgba(15,60,35,0.14)] ring-1 ring-black/5 backdrop-blur-xl">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === "/admin/more"
            ? pathname === href || (!TABS.slice(0, 4).some((tab) => isActive(pathname, tab.href)) && pathname.startsWith("/admin/"))
            : isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-[3.25rem] flex-1 flex-col items-center gap-0.5 rounded-full py-0.5 text-[10px] font-medium transition-colors",
                active ? "text-emerald-600" : "text-neutral-400 hover:text-neutral-600"
              )}
            >
              <Icon className="size-[18px]" strokeWidth={active ? 2.4 : 2.2} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>,
    document.body
  );
}

const TITLED = ["/admin/users", "/admin/listings", "/admin/investments", "/admin/disputes", "/admin/reviews", "/admin/events", "/admin/simulation"];

/** A heading for the console pages that list things. Pages with their own heading are left alone. */
export function AdminPageTitle() {
  const pathname = usePathname();
  const section = ADMIN_SECTIONS.find((item) => TITLED.includes(item.href) && isActive(pathname, item.href));
  if (!section) return null;
  return <h1 className="mb-5 text-2xl font-semibold tracking-tight">{section.label}</h1>;
}
