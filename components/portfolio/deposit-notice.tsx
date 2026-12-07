"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Tells the user how their deposit went. It sits just above the bottom navbar, stays for
 * 5 seconds, fades away, and clears the status from the address.
 */
export function DepositNotice({ status, reason }: { status: "success" | "failed" | null; reason?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);
  const [phase, setPhase] = React.useState<"show" | "fade" | "gone">(status ? "show" : "gone");

  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!status) return;
    setPhase("show");
    const fade = window.setTimeout(() => setPhase("fade"), 5000);
    const gone = window.setTimeout(() => {
      setPhase("gone");
      router.replace(pathname, { scroll: false });
    }, 5600);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [status, pathname, router]);

  if (!mounted || !status || phase === "gone") return null;

  const ok = status === "success";
  const Icon = ok ? CheckCircle2 : XCircle;

  return createPortal(
    <div
      role={ok ? "status" : "alert"}
      className="pointer-events-none fixed inset-x-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.6rem)] z-50 flex justify-center lg:bottom-6"
    >
      <div
        className={cn(
          "flex max-w-sm items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-semibold shadow-[0_10px_30px_rgba(15,60,35,0.18)] backdrop-blur-xl transition-opacity duration-500",
          ok ? "bg-emerald-600/95 text-white" : "bg-red-600/95 text-white",
          phase === "fade" ? "opacity-0" : "opacity-100"
        )}
      >
        <Icon className="size-5 shrink-0" />
        <span>{ok ? "Success" : "Failed"}</span>
        {!ok && reason ? <span className="min-w-0 truncate text-xs font-normal opacity-90">{reason}</span> : null}
      </div>
    </div>,
    document.body
  );
}
