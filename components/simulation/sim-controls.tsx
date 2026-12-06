"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { setSimulationAction } from "@/app/(app)/admin/admin-actions";

type Intensity = "low" | "normal" | "high";

/** Admin switch for the market simulation: pause, resume and how many events run per tick. */
export function SimControls({ enabled, intensity }: { enabled: boolean; intensity: Intensity }) {
  const router = useRouter();
  const { toast } = useToast();
  const [level, setLevel] = React.useState<Intensity>(intensity);
  const [pending, startTransition] = React.useTransition();

  function apply(nextEnabled: boolean, nextLevel: Intensity) {
    startTransition(async () => {
      const result = await setSimulationAction(nextEnabled, nextLevel);
      toast({
        variant: result.ok ? "success" : "error",
        title: result.ok ? "Simulation updated" : "Could not update the simulation",
        description: result.message,
      });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select
        value={level}
        onChange={(event) => {
          const next = event.target.value as Intensity;
          setLevel(next);
          apply(enabled, next);
        }}
        aria-label="Simulation intensity"
        className="w-40 bg-white"
        disabled={pending}
      >
        <option value="low">Low activity</option>
        <option value="normal">Normal activity</option>
        <option value="high">High activity</option>
      </Select>
      <Button type="button" variant={enabled ? "outline" : "default"} className={enabled ? "bg-white" : ""} disabled={pending} onClick={() => apply(!enabled, level)}>
        {enabled ? <Pause /> : <Play />}
        {enabled ? "Pause simulation" : "Resume simulation"}
      </Button>
    </div>
  );
}
