import { cn } from "@/lib/utils";

export function SignupProgress({
  current,
  total = 5,
}: {
  current: number;
  total?: number;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xs items-center" aria-label={`Step ${current} of ${total}`}>
      {Array.from({ length: total }).map((_, index) => (
        <div key={index} className="flex flex-1 items-center last:flex-none">
          <span
            className={cn(
              "size-5 shrink-0 rounded-full border-2 transition-all duration-500",
              index < current
                ? "border-emerald-600 bg-emerald-600 shadow-[0_2px_10px_rgba(16,185,129,0.35)]"
                : "border-slate-200 bg-white"
            )}
          />
          {index < total - 1 ? (
            <span
              className={cn(
                "h-[2px] flex-1 transition-colors duration-500",
                index < current - 1 ? "bg-emerald-600" : "bg-slate-200"
              )}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
