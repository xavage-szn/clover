"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Tabs({
  tabs,
  value,
  onValueChange,
  className,
}: {
  tabs: { value: string; label: React.ReactNode; content: React.ReactNode }[];
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}) {
  const [internal, setInternal] = React.useState(tabs[0]?.value);
  const active = value ?? internal;
  const select = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };

  return (
    <div className={cn("space-y-6", className)}>
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => select(tab.value)}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              active === tab.value
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) =>
        active === tab.value ? <div key={tab.value}>{tab.content}</div> : null
      )}
    </div>
  );
}
