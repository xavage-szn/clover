import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Feature = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** A small number or word on the icon, for example unread messages or the investor count. */
  badge?: string | number | null;
  highlight?: boolean;
};

/** Each feature of an opportunity is an icon that opens its own page. */
export function FeatureIcons({ features }: { features: Feature[] }) {
  return (
    <nav aria-label="Opportunity features" className="grid grid-cols-3 gap-3 sm:grid-cols-6">
      {features.map((feature) => {
        const Icon = feature.icon;
        const hasBadge = feature.badge !== undefined && feature.badge !== null && feature.badge !== "" && feature.badge !== 0;
        return (
          <Link
            key={feature.label}
            href={feature.href}
            className="group flex flex-col items-center gap-2 rounded-2xl p-1 text-center transition-transform active:scale-95"
          >
            <span
              className={cn(
                "relative flex size-12 items-center justify-center transition-transform group-hover:-translate-y-0.5",
                feature.highlight ? "text-emerald-600" : "text-emerald-800 group-hover:text-emerald-600"
              )}
            >
              <Icon className="size-8" strokeWidth={1.7} />
              {hasBadge ? (
                <span className="absolute -right-2 -top-0.5 flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-none tabular-nums text-white">
                  {feature.badge}
                </span>
              ) : null}
            </span>
            <span className="text-xs font-medium leading-tight text-foreground">{feature.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
