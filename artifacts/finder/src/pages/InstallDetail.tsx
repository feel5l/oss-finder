import { Link, useParams } from "wouter";
import { useEffect, useRef, useState } from "react";
import { useGetInstall, useRunInstall, useStopInstall, getGetInstallQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Play, Square, ExternalLink, Loader2 } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { useUI } from "@/lib/ui-store";
import { t } from "@/lib/i18n";

const ANSI_RE = /\x1b\[[0-9;]*[a-zA-Z]/g;

export default function InstallDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { lang } = useUI();
  const qc = useQueryClient();
  const detail = useGetInstall(id, { query: { refetchInterval: 8000, queryKey: getGetInstallQueryKey(id) } });
  const runMut = useRunInstall();
  const stopMut = useStopInstall();
  const [logs, setLogs] = useState<string>("");
  const [liveStatus, setLiveStatus] = useState<{ status?: string; runUrl?: string | null; projectType?: string | null; installPath?: string | null; error?: string | null } | null>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const seedRef = useRef<boolean>(false);

  useEffect(() => {
    setLogs("");
    seedRef.current = false;
    const es = new EventSource(`/api/installs/${id}/stream`);
    es.addEventListener("log", (e: MessageEvent) => {
      try {
        const chunk = JSON.parse(e.data) as string;
        setLogs((prev) => {
          // First "log" event from the server is the full snapshot of the persisted log.
          // Replace; subsequent live events append.
          if (!seedRef.current) {
            seedRef.current = true;
            return chunk.slice(-400000);
          }
          return (prev + chunk).slice(-400000);
        });
      } catch {}
    });
    es.addEventListener("status", (e: MessageEvent) => {
      try {
        const s = JSON.parse(e.data);
        setLiveStatus(s);
        qc.invalidateQueries({ queryKey: getGetInstallQueryKey(id) });
      } catch {}
    });
    es.addEventListener("end", () => {
      qc.invalidateQueries({ queryKey: getGetInstallQueryKey(id) });
    });
    es.onerror = () => {
      // Stream ends naturally; let polling take over
    };
    return () => { es.close(); };
  }, [id, qc]);

  useEffect(() => {
    if (termRef.current) {
      termRef.current.scrollTop = termRef.current.scrollHeight;
    }
  }, [logs]);

  const d = detail.data;
  const status = liveStatus?.status ?? d?.status ?? "PENDING";
  const runUrl = liveStatus?.runUrl ?? d?.runUrl ?? null;
  const projectType = liveStatus?.projectType ?? d?.projectType ?? null;
  const installPath = liveStatus?.installPath ?? d?.installPath ?? null;
  const cleanedLogs = (logs || d?.log || "").replace(ANSI_RE, "");

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <Link href="/installs" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-mono uppercase tracking-wider">
        <ArrowLeft className="w-3 h-3" /> {t("installs", lang)}
      </Link>

      {d && (
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{d.fullName}</h1>
            <div className="flex items-center gap-3 mt-2 text-xs font-mono text-muted-foreground flex-wrap">
              <StatusBadge status={status} />
              {projectType && <span><span className="text-muted-foreground/70">{t("type", lang)}:</span> {projectType}</span>}
              {installPath && <span className="truncate max-w-md"><span className="text-muted-foreground/70">{t("path", lang)}:</span> {installPath}</span>}
            </div>
            {d.error && <div className="mt-2 text-xs text-destructive">{d.error}</div>}
          </div>
          <div className="flex items-center gap-2">
            {runUrl && (
              <a href={runUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-primary-foreground text-sm font-medium" data-testid="open-run-url">
                <ExternalLink className="w-3.5 h-3.5" /> {t("open", lang)} {runUrl.replace(/^https?:\/\//, "")}
              </a>
            )}
            {status !== "RUNNING" ? (
              <button
                onClick={() => runMut.mutate({ id })}
                disabled={runMut.isPending || status === "CLONING" || status === "INSTALLING"}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-primary/40 text-primary text-sm hover-elevate disabled:opacity-50"
                data-testid="button-run"
              >
                {runMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} {t("run", lang)}
              </button>
            ) : (
              <button
                onClick={() => stopMut.mutate({ id })}
                disabled={stopMut.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-destructive/40 text-destructive text-sm hover-elevate disabled:opacity-50"
                data-testid="button-stop"
              >
                {stopMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />} {t("stop", lang)}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono">{t("liveTerminal", lang)}</div>
          <div className="text-[10px] font-mono text-muted-foreground">{cleanedLogs.length.toLocaleString()} chars</div>
        </div>
        <div ref={termRef} className="terminal-output rounded-lg border border-border h-[60vh]" data-testid="terminal-output">
          {cleanedLogs || "$ waiting for output…\n"}
        </div>
      </div>
    </div>
  );
}
