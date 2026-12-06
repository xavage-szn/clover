"use client";

import * as React from "react";
import { Clock3 } from "lucide-react";
import { cn, timeRemaining } from "@/lib/utils";

/** A live countdown that ticks every second and never causes a hydration mismatch. */
export function Countdown({
  to,
  prefix,
  closedLabel = "Ended",
  className,
  icon = true,
}: {
  to: string | null | undefined;
  prefix?: string;
  closedLabel?: string;
  className?: string;
  icon?: boolean;
}) {
  const [label, setLabel] = React.useState("");

  React.useEffect(() => {
    if (!to) return;
    const update = () => setLabel(timeRemaining(to, closedLabel));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [to, closedLabel]);

  if (!to) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 tabular-nums", className)}>
      {icon ? <Clock3 className="size-3.5" /> : null}
      {prefix ? `${prefix} ` : ""}
      {label || "…"}
    </span>
  );
}
