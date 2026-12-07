import type { Metadata, Viewport } from "next";
import { Comfortaa } from "next/font/google";
import { unstable_noStore as noStore } from "next/cache";
import "@/app/globals.css";
import { runtimePublicEnv } from "@/lib/env";
import { ToastProvider } from "@/components/ui/toast";
import { ShaderBackground } from "@/components/ui/light-amber-aurora-shader-background";
import { PageTransition } from "@/components/layout/page-transition";
import { RouteLoaderProvider } from "@/components/layout/route-loader";

// Self-hosted at build time, so the font loads reliably on every deployment.
const comfortaa = Comfortaa({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-comfortaa",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Clover — Invest in small agriculture",
    template: "%s · Clover",
  },
  description:
    "Clover connects small agro businesses with investors. List opportunities, negotiate offers, and release funds with investor approval.",
  applicationName: "Clover",
  manifest: "/manifest.webmanifest",
  // Saved to the iPhone home screen, it opens full screen like an app.
  appleWebApp: { capable: true, title: "Clover", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: "/Favicon.png",
    shortcut: "/Favicon.png",
    apple: "/Favicon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Pinch-zoom is off so the page behaves like an app screen.
  maximumScale: 1,
  userScalable: false,
  // Draw behind the notch and home indicator so the background fills the whole screen
  viewportFit: "cover",
  themeColor: "#eef9f2",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Read at request time so the browser gets the host's live public settings, not build-time leftovers.
  noStore();
  const publicEnv = JSON.stringify(runtimePublicEnv()).replace(/</g, "\\u003c");
  return (
    <html lang="en" className={comfortaa.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `window.__CLOVER_ENV__=${publicEnv};` }} />
      </head>
      <body>
        <ShaderBackground className="z-0" />
        <div className="relative z-10">
          <ToastProvider>
            <RouteLoaderProvider>
              <PageTransition>{children}</PageTransition>
            </RouteLoaderProvider>
          </ToastProvider>
        </div>
      </body>
    </html>
  );
}
