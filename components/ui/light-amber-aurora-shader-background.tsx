"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Drift = { x: [number, number]; y: [number, number]; skew: [number, number]; sy: [number, number]; o: [number, number]; ms: [number, number] };

const LAYERS: { name: string; className: string; drift: Drift }[] = [
  { name: "glow", className: "aurora-glow", drift: { x: [-14, 14], y: [-10, 10], skew: [0, 0], sy: [0.95, 1.2], o: [0.45, 0.9], ms: [9000, 16000] } },
  { name: "a", className: "aurora-curtain aurora-curtain-a", drift: { x: [-16, 16], y: [-5, 6], skew: [-14, 14], sy: [0.8, 1.2], o: [0.25, 0.75], ms: [7000, 14000] } },
  { name: "b", className: "aurora-curtain aurora-curtain-b", drift: { x: [-18, 18], y: [-6, 6], skew: [-16, 16], sy: [0.75, 1.25], o: [0.2, 0.7], ms: [8000, 17000] } },
  { name: "c", className: "aurora-curtain aurora-curtain-c", drift: { x: [-12, 12], y: [-6, 8], skew: [-12, 12], sy: [0.85, 1.2], o: [0.2, 0.6], ms: [10000, 19000] } },
];

const rand = ([min, max]: [number, number]) => min + Math.random() * (max - min);

/**
 * Northern lights: soft green curtains that wander on their own. Each layer
 * repeatedly picks a new random position, tilt, height and brightness, then
 * eases toward it over a random duration, so the motion never repeats.
 */
export function ShaderBackground({ className }: { className?: string }) {
  const refs = React.useRef<Record<string, HTMLDivElement | null>>({});

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let stopped = false;

    function move(name: string, drift: Drift) {
      const node = refs.current[name];
      if (!node || stopped) return;
      const duration = rand(drift.ms);
      node.style.setProperty("--aurora-ms", `${Math.round(duration)}ms`);
      node.style.setProperty("--aurora-x", `${rand(drift.x).toFixed(1)}%`);
      node.style.setProperty("--aurora-y", `${rand(drift.y).toFixed(1)}%`);
      node.style.setProperty("--aurora-skew", `${rand(drift.skew).toFixed(1)}deg`);
      node.style.setProperty("--aurora-sy", rand(drift.sy).toFixed(2));
      node.style.setProperty("--aurora-o", rand(drift.o).toFixed(2));
      timers.push(setTimeout(() => move(name, drift), duration * rand([0.55, 0.95])));
    }

    LAYERS.forEach((layer, index) => {
      timers.push(setTimeout(() => move(layer.name, layer.drift), 50 + index * 400));
    });

    return () => {
      stopped = true;
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={cn("aurora-root pointer-events-none overflow-hidden bg-[#eef9f2]", className)}
    >
      <div className="aurora-base" />
      {LAYERS.map((layer) => (
        <div
          key={layer.name}
          ref={(node) => {
            refs.current[layer.name] = node;
          }}
          className={layer.className}
        />
      ))}
      <div className="aurora-veil" />
    </div>
  );
}
