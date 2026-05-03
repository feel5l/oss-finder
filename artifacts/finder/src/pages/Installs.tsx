import { Link } from "wouter";
import { useListInstalls, useGetInstallStats, getListInstallsQueryKey, getGetInstallStatsQueryKey } from "@workspace/api-client-react";
import { formatDistanceToNow } from "date-fns";
import { Terminal, ArrowRight, Inbox } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { useUI } from "@/lib/ui-store";
import { t } from "@/lib/i18n";

export default function InstallsPage() {
  const { lang } = useUI();
  const installs = useListInstalls({ query: { refetchInterval: 5000, queryKey: getListInstallsQueryKey() } });
  const stats = useGetInstallStats({ query: { refetchInterval: 5000, queryKey: getGetInstallStatsQueryKey() } });

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex items-center gap-3 mb-1">
        <Terminal className="w-5 h-5 text-primary" />
        <h1 className="text-xl font-bold">{t("installs", lang)}</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-6">{t("history", lang)}</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {([
          { k: "total", v: stats.data?.total ?? 0, color: "text-foreground" },
          { k: "installed", v: stats.data?.installed ?? 0, color: "text-primary" },
          { k: "running", v: stats.data?.running ?? 0, color: "text-chart-3" },
          { k: "failed", v: stats.data?.failed ?? 0, color: "text-destructive" },
        ] as const).map((s) => (
          <div key={s.k} className="rounded-lg border border-border bg-card p-4">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">{t(s.k as never, lang)}</div>
            <div className={`text-2xl font-bold font-mono mt-1 ${s.color}`}>{s.v}</div>
          </div>
        ))}
      </div>

      {(installs.data ?? []).length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center bg-card/40">
          <Inbox className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
          <div className="text-base font-semibold mb-1">{t("noInstalls", lang)}</div>
          <div className="text-sm text-muted-foreground mb-4">{t("startSearching", lang)}</div>
          <Link href="/" className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium">
            {t("search", lang)} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40">
              <tr className="text-start text-[10px] uppercase tracking-wider text-muted-foreground font-mono">
                <th className="px-4 py-2 text-start">Repo</th>
                <th className="px-4 py-2 text-start">{t("status", lang)}</th>
                <th className="px-4 py-2 text-start">{t("type", lang)}</th>
                <th className="px-4 py-2 text-start">Started</th>
                <th className="px-4 py-2 text-end"></th>
              </tr>
            </thead>
            <tbody>
              {(installs.data ?? []).map((row) => (
                <tr key={row.id} className="border-t border-border hover:bg-secondary/30">
                  <td className="px-4 py-3 font-medium">{row.fullName}</td>
                  <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{row.projectType ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDistanceToNow(new Date(row.startedAt), { addSuffix: true })}</td>
                  <td className="px-4 py-3 text-end">
                    <Link href={`/installs/${row.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline" data-testid={`view-install-${row.id}`}>
                      {t("view", lang)} <ArrowRight className="w-3 h-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
