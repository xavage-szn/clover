"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const STORAGE_KEY = "clover:hide-balance";

/** Total balance with an eye button to hide the amount. The choice is remembered on this device. */
export function BalanceReveal({ total }: { total: number }) {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    setHidden(window.localStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  function toggle() {
    setHidden((current) => {
      const next = !current;
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }

  return (
    <div className="mt-6 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Total balance</p>
      <div className="mt-1 flex items-center justify-center gap-3">
        <p
          className="font-display text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl"
          aria-live="polite"
        >
          {hidden ? "₦ ••••••" : formatCurrency(total)}
        </p>
        <button
          type="button"
          onClick={toggle}
          aria-label={hidden ? "Show balance" : "Hide balance"}
          aria-pressed={hidden}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
        >
          {hidden ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
        </button>
      </div>
    </div>
  );
}
