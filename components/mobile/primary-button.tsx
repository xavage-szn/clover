import { cn } from "@/lib/utils";

export function PrimaryButton({
  children,
  className,
  variant = "brand",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "brand" | "outline" | "mint";
}) {
  return (
    <button
      className={cn(
        "inline-flex h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        variant === "brand" &&
          "bg-gradient-to-r from-emerald-600 to-[#064e26] text-white shadow-[0_12px_28px_rgba(6,78,34,0.28)]",
        variant === "outline" &&
          "border border-black/10 bg-white/80 text-foreground shadow-sm",
        variant === "mint" && "bg-mint text-brand shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
