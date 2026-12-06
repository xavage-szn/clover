import { runTick } from "@/lib/simulation/engine";

const FLAG = Symbol.for("clover.simulation.autopilot");

/**
 * Starts the market on its own when the server boots, so nobody has to open the app or run a
 * command. It ticks every few seconds. The database lets only one tick through per few seconds,
 * so several server instances (or open browser tabs) never speed the market up.
 */
export function startAutopilot() {
  if (process.env.SIM_AUTOPILOT === "false") return;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;

  const scope = globalThis as unknown as Record<symbol, boolean>;
  if (scope[FLAG]) return;
  scope[FLAG] = true;

  const loop = async () => {
    try {
      await runTick({ minGapSeconds: 3 });
    } catch {
      // A failed tick is logged by the engine. The next one tries again.
    } finally {
      const timer = setTimeout(loop, 4000 + Math.random() * 4000);
      if (typeof timer === "object" && "unref" in timer) timer.unref();
    }
  };

  const first = setTimeout(loop, 3000);
  if (typeof first === "object" && "unref" in first) first.unref();
}
