/** The round Clover seal that sits on each signature. */
export function CloverStamp({ label = "VERIFIED", className }: { label?: string; className?: string }) {
  const ticks = Array.from({ length: 36 }, (_, index) => index);
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Clover stamp" style={{ transform: "rotate(-12deg)" }}>
      <circle cx="50" cy="50" r="46" fill="none" stroke="#047857" strokeWidth="2.4" />
      <circle cx="50" cy="50" r="39" fill="none" stroke="#047857" strokeWidth="0.9" />
      {ticks.map((tick) => {
        const angle = (tick / ticks.length) * Math.PI * 2;
        return (
          <line
            key={tick}
            x1={50 + Math.cos(angle) * 41}
            y1={50 + Math.sin(angle) * 41}
            x2={50 + Math.cos(angle) * 44}
            y2={50 + Math.sin(angle) * 44}
            stroke="#047857"
            strokeWidth="0.9"
          />
        );
      })}
      {/* the sprout */}
      <path d="M50 49 C44 44 36 44 34 36 C42 35 49 39 50 49 Z" fill="#047857" />
      <path d="M50 49 C54 42 61 40 66 33 C66 41 61 48 50 49 Z" fill="#047857" />
      <path d="M48.6 48 L51.4 48 L50.6 58 L49.4 58 Z" fill="#047857" />
      <text x="50" y="68" textAnchor="middle" fontSize="11" fontWeight="800" fill="#047857" letterSpacing="1.5" fontFamily="Arial, Helvetica, sans-serif">
        CLOVER
      </text>
      <text x="50" y="78" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#047857" letterSpacing="1.2" fontFamily="Arial, Helvetica, sans-serif">
        {label}
      </text>
    </svg>
  );
}
