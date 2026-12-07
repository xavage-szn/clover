import Link from "next/link";
import { AdminBottomNav, AdminPageTitle, AdminSidebar } from "@/components/admin/admin-nav";
import { AdminSignOut } from "@/components/admin/admin-sign-out";
import { CloverLogo } from "@/components/mobile/clover-logo";
import type { Profile } from "@/lib/types";

/** The shell around the admin console. It looks and moves like the app: fixed top bar, floating bottom bar. */
export function AdminFrame({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-transparent">
      <header className="header-blend fixed inset-x-0 top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-6">
        <Link href="/admin" className="flex items-center gap-2.5">
          <CloverLogo height={26} />
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700">Admin</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden max-w-48 truncate text-muted-foreground sm:block">{profile.full_name}</span>
          <AdminSignOut />
        </div>
      </header>
      <div aria-hidden className="h-[calc(3.5rem+env(safe-area-inset-top))]" />

      <AdminSidebar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-8 lg:pl-72 lg:pr-8">
        <AdminPageTitle />
        {children}
      </main>
      <AdminBottomNav />
    </div>
  );
}
