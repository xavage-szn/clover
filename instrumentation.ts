/**
 * Runs once when the server starts. It switches on the market simulation so bots start
 * investing, voting and listing without anyone opening the app or running a command.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startAutopilot } = await import("./lib/simulation/autopilot");
    startAutopilot();
  }
}
