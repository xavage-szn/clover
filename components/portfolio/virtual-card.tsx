"use client";

import * as React from "react";
import { Copy, Eye, EyeOff, Loader2, RotateCw } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { cn, formatCurrency } from "@/lib/utils";

type Details = { number: string; cvv: string; expiry: string; last4: string };

function groupNumber(number: string) {
  return number.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function VisaMark({ className }: { className?: string }) {
  return (
    <span
      aria-label="Visa"
      className={cn("select-none font-black italic leading-none tracking-tighter", className)}
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      VISA
    </span>
  );
}

/**
 * A virtual debit card that flips over like a real one. The front shows the balance, a masked
 * number and expiry. Flip, show/hide and copy are icon buttons on the card itself. Full number
 * and CVV are fetched only when the owner asks to see them.
 */
export function VirtualCard({
  holder,
  last4,
  expiry,
  balance,
  variant = "green",
  balanceLabel = "Balance",
  tier,
}: {
  holder: string;
  last4: string;
  expiry: string;
  balance: number;
  /** The black platinum card is the company revenue account's. */
  variant?: "green" | "platinum";
  balanceLabel?: string;
  tier?: string;
}) {
  const platinum = variant === "platinum";
  const { toast } = useToast();
  const [flipped, setFlipped] = React.useState(false);
  const [revealed, setRevealed] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [details, setDetails] = React.useState<Details | null>(null);

  async function loadDetails(): Promise<Details | null> {
    if (details) return details;
    setLoading(true);
    try {
      const response = await fetch("/api/card", { cache: "no-store" });
      if (!response.ok) throw new Error("We could not load your card details.");
      const data = (await response.json()) as Details;
      setDetails(data);
      return data;
    } catch (error) {
      toast({
        title: "Card details unavailable",
        description: error instanceof Error ? error.message : "Try again in a moment.",
        variant: "error",
      });
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function toggleReveal() {
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (await loadDetails()) setRevealed(true);
  }

  async function copyNumber() {
    const data = await loadDetails();
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.number);
      toast({ title: "Card number copied", description: "Paste it wherever you need it.", variant: "success" });
    } catch {
      toast({ title: "Could not copy", description: "Your browser blocked clipboard access.", variant: "error" });
    }
  }

  const shownNumber = revealed && details ? groupNumber(details.number) : `•••• •••• •••• ${last4}`;
  const shownCvv = revealed && details ? details.cvv : "•••";

  const actions = [
    { label: "Flip card", icon: RotateCw, onClick: () => setFlipped((value) => !value) },
    { label: revealed ? "Hide details" : "Show details", icon: revealed ? EyeOff : Eye, onClick: () => void toggleReveal() },
    { label: "Copy number", icon: Copy, onClick: () => void copyNumber() },
  ];

  return (
    <div>
      <div className="relative mx-auto w-full max-w-[26rem] [perspective:1400px]">
        <div
          className={cn(
            "relative aspect-[1.586/1] w-full transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] motion-reduce:duration-150",
            flipped && "[transform:rotateY(180deg)]"
          )}
        >
          {/* Front */}
          <div
            aria-hidden={flipped}
            className={cn(
              "absolute inset-0 overflow-hidden rounded-[1.4rem] p-5 text-white [backface-visibility:hidden] sm:p-6",
              platinum
                ? "bg-gradient-to-br from-neutral-600 via-neutral-900 to-black ring-1 ring-inset ring-white/15"
                : "bg-gradient-to-br from-emerald-500 via-emerald-800 to-neutral-950"
            )}
          >
            <div aria-hidden className={cn("absolute -right-20 -top-24 size-72 rounded-full blur-3xl", platinum ? "bg-slate-200/20" : "bg-emerald-200/25")} />
            <div aria-hidden className={cn("absolute -bottom-28 -left-16 size-72 rounded-full blur-3xl", platinum ? "bg-zinc-300/10" : "bg-lime-300/15")} />
            <div
              aria-hidden
              className={cn(
                "absolute inset-0",
                platinum
                  ? "bg-[linear-gradient(115deg,transparent_28%,rgba(255,255,255,0.2)_46%,transparent_62%)]"
                  : "bg-[linear-gradient(115deg,transparent_30%,rgba(255,255,255,0.14)_45%,transparent_60%)]"
              )}
            />

            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-start justify-between">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/clover.png" alt="Clover" className="h-6 w-auto brightness-0 invert" />
                {tier ? <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.34em] text-white/70">{tier}</span> : null}
              </div>

              <div className="space-y-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-white/60">{balanceLabel}</p>
                  <p className="font-display mt-0.5 text-[1.7rem] font-bold leading-none tabular-nums tracking-tight sm:text-[2rem]">
                    {formatCurrency(balance)}
                  </p>
                </div>
                <p className="font-mono text-[1.12rem] tracking-[0.14em] sm:text-[1.3rem]" aria-label="Card number">
                  {shownNumber}
                </p>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="flex min-w-0 gap-6">
                  <div className="min-w-0">
                    <p className="text-[8px] uppercase tracking-[0.2em] text-white/60">Card holder</p>
                    <p className="mt-0.5 truncate text-[13px] font-medium uppercase tracking-wider">{holder}</p>
                  </div>
                  <div>
                    <p className="text-[8px] uppercase tracking-[0.2em] text-white/60">Valid thru</p>
                    <p className="mt-0.5 font-mono text-[13px] tracking-wider">{revealed && details ? details.expiry : expiry}</p>
                  </div>
                </div>
                <VisaMark className="text-[1.9rem] text-white" />
              </div>
            </div>
          </div>

          {/* Back */}
          <div
            aria-hidden={!flipped}
            className="absolute inset-0 overflow-hidden rounded-[1.4rem] bg-gradient-to-br from-neutral-800 via-neutral-900 to-black text-white [backface-visibility:hidden] [transform:rotateY(180deg)]"
          >
            <div className="mt-6 h-11 w-full bg-black" />
            <div className="mt-5 flex items-center gap-3 px-5 sm:px-6">
              <div className="flex h-10 flex-1 items-center rounded-sm bg-[repeating-linear-gradient(-45deg,#f4f4f2_0,#f4f4f2_6px,#e4e4df_6px,#e4e4df_12px)] px-3">
                <span className="font-serif text-sm italic text-neutral-500">Authorized signature</span>
              </div>
              <div className="text-center">
                <p className="text-[8px] uppercase tracking-[0.2em] text-white/60">CVV</p>
                <p className="mt-0.5 rounded-sm bg-white px-3 py-2 font-mono text-sm font-semibold tracking-[0.3em] text-neutral-900">
                  {shownCvv}
                </p>
              </div>
            </div>
            <p className="mt-4 px-5 text-[9px] leading-relaxed text-white/55 sm:px-6">
              This is a Clover test card for demonstration. It is not issued by a bank or card network and
              cannot be used for payments. Fund your balance with Add money.
            </p>
            <div className="absolute inset-x-5 bottom-4 flex items-end justify-between sm:inset-x-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/clover.png" alt="Clover" className="h-5 w-auto opacity-80 brightness-0 invert" />
              <VisaMark className="text-2xl text-white/90" />
            </div>
          </div>
        </div>

        {/* Icon controls live on the card itself and stay put while it flips */}
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 sm:right-4 sm:top-4">
          {actions.map((action) => {
            const Icon = action.icon;
            const busy = loading && action.label !== "Flip card";
            return (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                disabled={busy}
                aria-label={action.label}
                title={action.label}
                className="flex size-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
