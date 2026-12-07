import * as React from "react";
import { cn } from "@/lib/utils";

/** A line field: just an underline, no box. */
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-none border-0 border-b border-black/25 bg-transparent px-0 py-2 text-sm text-foreground shadow-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-emerald-600 focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive",
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = "Input";

export { Input };
