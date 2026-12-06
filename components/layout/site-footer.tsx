import Link from "next/link";
import { FOOTER_LINKS, LEGAL_LINKS } from "@/lib/site-pages";

/** Small deterministic PRNG so the scattered marks are identical on server and client. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MARKS = (() => {
  const random = mulberry32(2026);
  return Array.from({ length: 46 }, (_, index) => ({
    id: index,
    left: Math.round(random() * 980) / 10,
    top: Math.round(random() * 940) / 10,
    height: Math.round(26 + random() * 92),
    rotate: Math.round((random() - 0.5) * 80),
    opacity: Math.round((0.05 + random() * 0.13) * 100) / 100,
    flip: random() > 0.7,
  }));
})();

/** Many scattered sprout marks from the logo that fade out toward the top. */
function FooterWatermark() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 [mask-image:linear-gradient(0deg,#000_0%,rgba(0,0,0,0.7)_40%,transparent_92%)]"
    >
      {MARKS.map((mark) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={mark.id}
          src="/clover-mark.png"
          alt=""
          className="absolute w-auto select-none"
          style={{
            left: `${mark.left}%`,
            top: `${mark.top}%`,
            height: mark.height,
            opacity: mark.opacity,
            transform: `rotate(${mark.rotate}deg)${mark.flip ? " scaleX(-1)" : ""}`,
          }}
        />
      ))}
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative mt-16 overflow-hidden pt-24">
      <FooterWatermark />
      <div className="relative mx-auto max-w-7xl px-4 pb-10 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="inline-flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/clover.png" alt="clover" className="h-9 w-auto brightness-0" />
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Clover is a peer-to-peer investment platform connecting small agro businesses with
              investors who want transparent, negotiable deals.
            </p>
          </div>
          {FOOTER_LINKS.map((column) => (
            <div key={column.title}>
              <p className="text-xs font-semibold uppercase tracking-widest">{column.title}</p>
              <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 pt-6 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Clover. All rights reserved.</p>
          <div className="flex flex-wrap gap-5">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-foreground">
                {link.label}
              </Link>
            ))}
            <span>Test platform · Paystack sandbox</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
