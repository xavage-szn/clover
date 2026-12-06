import type { Metadata } from "next";
import "@/app/globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { ShaderBackground } from "@/components/ui/light-amber-aurora-shader-background";
import { PageTransition } from "@/components/layout/page-transition";

export const metadata: Metadata = {
  title: {
    default: "Clover — Invest in small agriculture",
    template: "%s · Clover",
  },
  description:
    "Clover connects small agro businesses with investors. List opportunities, negotiate offers, and release funds with investor approval.",
  icons: {
    icon: "/Favicon.png",
    shortcut: "/Favicon.png",
    apple: "/Favicon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ShaderBackground className="fixed inset-0 z-0 h-screen w-full" />
        <div className="relative z-10">
          <ToastProvider>
            <PageTransition>{children}</PageTransition>
          </ToastProvider>
        </div>
      </body>
    </html>
  );
}
