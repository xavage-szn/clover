import { LoaderMark } from "@/components/layout/loader-mark";

/** Shown inside the page area while a page loads, so the navbars stay put. The logo plays in grey. */
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading" className="flex min-h-[58dvh] items-center justify-center">
      <div className="loader-logo-in opacity-40 grayscale">
        <LoaderMark />
      </div>
    </div>
  );
}
