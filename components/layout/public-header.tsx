"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

const AUTH_PATHS = ["/signin", "/signup", "/onboarding"];

export function PublicHeader() {
  const pathname = usePathname();
  if (AUTH_PATHS.some((path) => pathname.startsWith(path))) return null;

  return (
    <>
      <header className="header-blend fixed inset-x-0 top-0 z-30 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/clover.png" alt="clover" className="h-8 w-auto brightness-0" />
          </Link>
          <nav className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/listings">Explore</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/signin">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/signup">Get started</Link>
            </Button>
          </nav>
        </div>
      </header>
      {/* Reserves the space the fixed header occupies */}
      <div className="h-[calc(4rem+env(safe-area-inset-top))]" aria-hidden />
    </>
  );
}
