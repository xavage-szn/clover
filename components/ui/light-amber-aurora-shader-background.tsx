"use client";

import { cn } from "@/lib/utils";

/**
 * White Aurora — a lightweight, purely CSS animated background.
 * Multiple blurred, morphing gradient layers drift over an ivory base to
 * recreate a soft northern-lights atmosphere in Clover green tones.
 */
export function ShaderBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 overflow-hidden bg-[#fdfefc]",
        className
      )}
    >
      <div className="aurora-base" />
      <div className="aurora-layer aurora-layer-one" />
      <div className="aurora-layer aurora-layer-two" />
      <div className="aurora-layer aurora-layer-three" />
      <div className="aurora-layer aurora-layer-four" />
      <div className="aurora-veil" />
    </div>
  );
}
