"use client";

import { AdminSignOut } from "@/components/admin/admin-sign-out";

/** Shows what went wrong on an admin page, instead of a blank screen. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border bg-white/90 p-6 text-center shadow-sm">
      <p className="text-base font-semibold">This admin page could not load</p>
      <p className="mt-2 text-sm text-muted-foreground">
        {error.message || "Something went wrong."} If you recently ran new SQL, make sure every file ran without errors.
      </p>
      <div className="mt-4 flex items-center justify-center gap-3">
        <button type="button" onClick={reset} className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white">
          Try again
        </button>
        <AdminSignOut />
      </div>
    </div>
  );
}
