export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; dot: string }> = {
    PENDING:    { bg: "bg-muted",                 text: "text-muted-foreground",   dot: "bg-muted-foreground" },
    CLONING:    { bg: "bg-chart-3/10",            text: "text-chart-3",            dot: "bg-chart-3 animate-pulse" },
    INSTALLING: { bg: "bg-chart-4/10",            text: "text-chart-4",            dot: "bg-chart-4 animate-pulse" },
    INSTALLED:  { bg: "bg-primary/10",            text: "text-primary",            dot: "bg-primary" },
    RUNNING:    { bg: "bg-primary/15",            text: "text-primary",            dot: "bg-primary animate-pulse" },
    STOPPED:    { bg: "bg-secondary",             text: "text-secondary-foreground", dot: "bg-muted-foreground" },
    FAILED:     { bg: "bg-destructive/10",        text: "text-destructive",        dot: "bg-destructive" },
  };
  const s = map[status] ?? map.PENDING;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono uppercase tracking-wider ${s.bg} ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}
