import { cn } from "@/lib/utils";

export function CloverLogo({
  className,
  height = 28,
}: {
  className?: string;
  height?: number;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/clover.png"
      alt="Clover"
      className={cn("clover-logo block w-auto", className)}
      style={{ height }}
    />
  );
}
