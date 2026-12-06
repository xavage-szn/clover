"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only stars, or a picker when onChange is given. */
export function StarRating({
  value,
  onChange,
  size = "md",
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: "sm" | "md";
}) {
  const dimension = size === "sm" ? "size-3.5" : "size-6";
  return (
    <div className="inline-flex items-center gap-0.5" role={onChange ? "radiogroup" : "img"} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const icon = <Star className={cn(dimension, filled ? "fill-amber-400 text-amber-400" : "text-slate-300")} />;
        return onChange ? (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={filled && star === value}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            onClick={() => onChange(star)}
            className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {icon}
          </button>
        ) : (
          <span key={star}>{icon}</span>
        );
      })}
    </div>
  );
}
