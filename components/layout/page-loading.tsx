import { LoaderMark } from "@/components/layout/loader-mark";

/** Shown inside the page area while a page loads, so the navbars stay put. The logo plays in grey. */
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading" className="flex min-h-[58dvh] items-center justify-center">
      {/* The grey is on the outer layer, because the rise animation owns the inner one's filter. */}
      <div style={{ filter: "grayscale(1) brightness(1.35)", opacity: 0.55 }}>
        <div className="loader-logo-in">
          <LoaderMark className="!w-[min(15.8vw,4.2rem)]" />
        </div>
      </div>
    </div>
  );
}
