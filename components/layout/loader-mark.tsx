/** The Clover wordmark with the animated V. Used by the page loader and the in-page loading state. */
export function LoaderMark({ className }: { className?: string }) {
  return (
    <div
      className={`relative w-[min(36vw,9.5rem)] select-none ${className ?? ""}`}
      style={{ aspectRatio: "1564 / 429" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/clover-wordmark.png" alt="Clover" className="absolute inset-0 h-full w-full" draggable={false} />
      {/* The V sprouts from its base, then sways with a light passing through it */}
      <div aria-hidden className="loader-v absolute inset-0" />
    </div>
  );
}
