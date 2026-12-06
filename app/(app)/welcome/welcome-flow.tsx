"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { SignupProgress } from "@/components/mobile/signup-progress";
import { cn } from "@/lib/utils";

function SuccessIllustration() {
  return (
    <svg viewBox="0 0 180 180" className="size-44 sm:size-52" role="img" aria-label="Verified Clover document">
      <circle cx="90" cy="90" r="76" fill="#ecfdf3" />
      <circle cx="90" cy="90" r="60" fill="#d1fae5" opacity="0.55" />

      {/* Flat clover leaves */}
      <g transform="translate(52 120)">
        <path d="M0 0 C-9 -5 -11 -15 0 -20 C11 -15 9 -5 0 0 Z" fill="#34d399" />
        <path d="M0 0 C-9 -5 -11 -15 0 -20 C11 -15 9 -5 0 0 Z" fill="#10b981" transform="rotate(90)" />
        <path d="M0 0 C-9 -5 -11 -15 0 -20 C11 -15 9 -5 0 0 Z" fill="#059669" transform="rotate(180)" />
        <path d="M0 0 C-9 -5 -11 -15 0 -20 C11 -15 9 -5 0 0 Z" fill="#6ee7b7" transform="rotate(270)" />
        <circle cx="0" cy="0" r="3.5" fill="#065f46" />
      </g>

      {/* Flat document with a verified check */}
      <rect x="70" y="32" width="62" height="86" rx="11" fill="#ffffff" stroke="#a7f3d0" strokeWidth="2" />
      <rect x="82" y="52" width="38" height="5" rx="2.5" fill="#d1fae5" />
      <rect x="82" y="66" width="30" height="5" rx="2.5" fill="#d1fae5" />
      <rect x="82" y="80" width="34" height="5" rx="2.5" fill="#d1fae5" />
      <circle cx="120" cy="110" r="19" fill="#059669" />
      <path
        d="M111 110 l6 6 12 -13"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WelcomeFlow() {
  const router = useRouter();
  const [leaving, setLeaving] = React.useState(false);

  React.useEffect(() => {
    const fadeTimer = window.setTimeout(() => setLeaving(true), 1900);
    const redirectTimer = window.setTimeout(() => router.replace("/"), 2500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(redirectTimer);
    };
  }, [router]);

  return (
    <main className="fixed inset-0 z-50 overflow-y-auto bg-transparent">
      <div
        className={cn(
          "mx-auto flex min-h-full w-full max-w-[430px] flex-col items-center px-6 pb-16 pt-10 transition-all duration-700 ease-out sm:px-8",
          leaving && "scale-105 opacity-0"
        )}
      >
        <CloverLogo height={40} />

        <div className="mt-8 w-full max-w-xs">
          <SignupProgress current={5} />
        </div>

        <div className="animate-welcome mt-16 flex justify-center">
          <SuccessIllustration />
        </div>

        <div className="animate-fade-up mt-12 text-center">
          <h1 className="text-[30px] font-bold tracking-tight text-slate-900 sm:text-[34px]">
            You&apos;re all set!
          </h1>
          <p className="mx-auto mt-3 max-w-xs text-[14px] leading-relaxed text-slate-500">
            Welcome to Clover. Let&apos;s grow together.
          </p>
        </div>

        <p className="animate-fade-up mt-10 text-[11px] text-slate-400">Taking you to your dashboard…</p>
      </div>
    </main>
  );
}
