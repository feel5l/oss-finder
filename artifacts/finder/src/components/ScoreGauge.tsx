export function ScoreGauge({ value, label, color = "primary", size = 56 }: { value: number; label: string; color?: "primary" | "accent" | "chart-3"; size?: number }) {
  const v = Math.max(0, Math.min(100, value));
  const stroke = 5;
  const r = size / 2 - stroke;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - v / 100);
  const stroke_color = color === "primary" ? "hsl(var(--primary))" : color === "accent" ? "hsl(var(--accent))" : "hsl(var(--chart-3))";
  return (
    <div className="flex flex-col items-center gap-1" style={{ width: size }}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(var(--border))" strokeWidth={stroke} fill="none" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={stroke_color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 600ms ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold">
          {v}
        </div>
      </div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">{label}</div>
    </div>
  );
}
