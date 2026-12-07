/** A tiny price line for the market list. */
export function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <div className="h-8 w-20" aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 80},${30 - ((value - min) / span) * 28 - 1}`)
    .join(" ");
  return (
    <svg viewBox="0 0 80 30" className="h-8 w-20" aria-hidden>
      <polyline fill="none" stroke={up ? "#059669" : "#dc2626"} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" points={points} />
    </svg>
  );
}
