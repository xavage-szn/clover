import { Check } from "lucide-react";
import { STAGE_STEPS, stageIndex, type StageKey } from "@/lib/lifecycle";
import { cn } from "@/lib/utils";

/** The five stages of a project, with the current one lit and a line about what is happening now. */
export function StageTimeline({ stage }: { stage: StageKey }) {
  const current = stageIndex(stage);
  if (current < 0) return null;
  const active = STAGE_STEPS[current]!;

  return (
    <section aria-label="Project stages" className="space-y-3">
      <ol className="flex items-start">
        {STAGE_STEPS.map((step, index) => {
          const done = index < current || (stage === "settled" && index === current);
          const here = index === current && stage !== "settled";
          return (
            <li key={step.key} className="relative flex flex-1 flex-col items-center text-center">
              {index > 0 ? (
                <span
                  aria-hidden
                  className={cn("absolute right-1/2 top-3 h-0.5 w-full", index <= current ? "bg-emerald-600" : "bg-black/10")}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 flex size-6 items-center justify-center rounded-full text-[10px] font-bold",
                  done ? "bg-emerald-600 text-white" : here ? "bg-emerald-600 text-white ring-4 ring-emerald-600/20" : "bg-black/10 text-muted-foreground"
                )}
              >
                {done ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span className={cn("mt-1.5 text-[10px] font-semibold leading-tight sm:text-xs", here || done ? "text-foreground" : "text-muted-foreground")}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-center text-xs text-muted-foreground">{active.hint}</p>
    </section>
  );
}
