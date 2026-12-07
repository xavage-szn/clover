import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const PillInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & {
    icon?: LucideIcon;
    trailing?: React.ReactNode;
    error?: string;
  }
>(({ icon: Icon, trailing, error, className, ...props }, ref) => (
  <div className="w-full">
    <div
      className={cn(
        "flex h-[54px] items-center gap-3 border-b border-black/25 bg-transparent px-0 transition-colors focus-within:border-emerald-600",
        error && "border-red-500",
        className
      )}
    >
      {Icon ? <Icon className="size-5 shrink-0 text-slate-400" /> : null}
      <input
        ref={ref}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-slate-400"
        {...props}
      />
      {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
    </div>
    {error ? <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : null}
  </div>
));
PillInput.displayName = "PillInput";

export function PillSelect({
  icon: Icon,
  children,
  trailing,
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  icon?: LucideIcon;
  trailing?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-[54px] items-center gap-3 border-b border-black/25 bg-transparent px-0",
        className
      )}
    >
      {Icon ? <Icon className="size-5 shrink-0 text-slate-400" /> : null}
      <select
        className="min-w-0 flex-1 appearance-none bg-transparent text-[15px] text-foreground outline-none"
        {...props}
      >
        {children}
      </select>
      {trailing ?? (
        <svg className="size-4 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m6 9 6 6 6-6" />
        </svg>
      )}
    </div>
  );
}
