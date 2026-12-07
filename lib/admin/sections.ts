import {
  Activity,
  BarChart3,
  Banknote,
  Bot,
  Building2,
  Coins,
  LandPlot,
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

export type AdminSection = { href: string; label: string; icon: LucideIcon };

/**
 * Every section of the console. The desktop sidebar and the More page both list these. It lives outside
 * the client navigation file so server pages can read it as plain data.
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/profile", label: "My profile and revenue", icon: Coins },
  { href: "/admin/send-funds", label: "Send funds", icon: Send },
  { href: "/admin/market", label: "Companies", icon: LandPlot },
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
