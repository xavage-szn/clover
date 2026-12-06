import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AdminSignOut } from "@/components/admin/admin-sign-out";
import { CloverLogo } from "@/components/mobile/clover-logo";
import type { Profile } from "@/lib/types";

/** The shell around the admin console. It is separate from the investor and farmer app. */
export function AdminFrame({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-transparent">
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <CloverLogo height={24} />
            <span className="rounded-full bg-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">Admin</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden max-w-48 truncate text-muted-foreground sm:block">{profile.full_name}</span>
            <Link href="/" className="hidden items-center gap-1 text-muted-foreground hover:text-foreground sm:inline-flex">
              Site <ExternalLink className="size-3" />
            </Link>
            <AdminSignOut />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
