import { Link, useLocation, useParams } from "wouter";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useGetRepoDetails, useGetRepoReadme, useStartInstall, getListInstallsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Star, GitFork, Eye, Circle, ExternalLink, Award, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ScoreGauge } from "@/components/ScoreGauge";
import { useUI } from "@/lib/ui-store";
import { t } from "@/lib/i18n";
import { useState } from "react";

export default function RepoPage() {
  const params = useParams<{ owner: string; repo: string }>();
  const { owner, repo } = params;
  const { lang } = useUI();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const details = useGetRepoDetails(owner, repo);
  const readme = useGetRepoReadme(owner, repo);
  const startInstall = useStartInstall();
  const [busy, setBusy] = useState(false);

  async function install() {
    if (!details.data) return;
    setBusy(true);
    try {
      const r = await startInstall.mutateAsync({
        data: { owner, repo, branch: details.data.defaultBranch ?? null, autoRun: false, searchId: null },
      });
      qc.invalidateQueries({ queryKey: getListInstallsQueryKey() });
      navigate(`/installs/${r.id}`);
    } finally { setBusy(false); }
  }

  const d = details.data;

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-mono uppercase tracking-wider">
        <ArrowLeft className="w-3 h-3" /> {t("back", lang)}
      </Link>

      {details.isLoading && <div className="mt-8 h-32 rounded border border-border bg-card animate-pulse" />}
      {details.isError && <div className="mt-8 p-4 rounded border border-destructive/40 bg-destructive/10 text-sm text-destructive">{(details.error as Error).message}</div>}

      {d && (
        <>
          <div className="mt-4 flex items-start justify-between gap-6 flex-wrap">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold">{d.fullName}</h1>
              {d.description && <p className="text-muted-foreground mt-2">{d.description}</p>}
              <div className="flex items-center gap-4 mt-3 text-xs font-mono text-muted-foreground flex-wrap">
                <span className="inline-flex items-center gap-1"><Star className="w-3 h-3" /> {d.stars.toLocaleString()}</span>
                <span className="inline-flex items-center gap-1"><GitFork className="w-3 h-3" /> {d.forks.toLocaleString()}</span>
                <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" /> {d.watchers.toLocaleString()}</span>
                <span className="inline-flex items-center gap-1"><Circle className="w-3 h-3" /> {d.openIssues.toLocaleString()}</span>
                {d.license && <span className="px-1.5 py-0.5 rounded bg-secondary">{d.license}</span>}
                {d.language && <span className="px-1.5 py-0.5 rounded bg-chart-3/10 text-chart-3">{d.language}</span>}
                {d.pushedAt && <span>{t("pushedAgo", lang)}: {formatDistanceToNow(new Date(d.pushedAt), { addSuffix: true })}</span>}
              </div>
              <div className="flex flex-wrap gap-1 mt-3">
                {d.topics.map((tp) => (
                  <span key={tp} className="text-[10px] px-1.5 py-0.5 rounded bg-secondary/60 font-mono">#{tp}</span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <ScoreGauge value={d.healthScore} label={t("health", lang)} size={64} />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              onClick={install}
              disabled={busy || d.archived}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
              data-testid="button-install-repo"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
              {busy ? t("installing", lang) : t("install", lang)}
            </button>
            <a
              href={`https://replit.com/new/github/${owner}/${repo}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-accent/40 text-accent text-sm font-medium hover-elevate"
              data-testid="button-deploy-replit"
            >
              <ExternalLink className="w-4 h-4" /> {t("deployToReplit", lang)}
            </a>
            <a
              href={d.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-border text-sm hover-elevate"
            >
              <ExternalLink className="w-4 h-4" /> GitHub
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8">
            <section>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-3">{t("readme", lang)}</div>
              <div className="rounded-lg border border-border bg-card p-6">
                {readme.isLoading && <div className="h-40 animate-pulse" />}
                {readme.data && (
                  <div className="prose-terminal max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
                      {readme.data.content || "_No README found._"}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            </section>
            <aside className="space-y-6">
              {d.latestRelease && (
                <div className="rounded-lg border border-border bg-card p-4">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-2">{t("latestRelease", lang)}</div>
                  <a href={d.latestRelease.url} target="_blank" rel="noreferrer" className="text-sm font-semibold hover:text-primary inline-flex items-center gap-1">
                    {d.latestRelease.name || d.latestRelease.tag} <ExternalLink className="w-3 h-3" />
                  </a>
                  {d.latestRelease.publishedAt && (
                    <div className="text-[11px] text-muted-foreground font-mono mt-1">
                      {formatDistanceToNow(new Date(d.latestRelease.publishedAt), { addSuffix: true })}
                    </div>
                  )}
                </div>
              )}
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-3">{t("contributors", lang)}</div>
                <div className="flex flex-wrap gap-2">
                  {d.contributors.map((c) => (
                    <a key={c.login} href={c.url} target="_blank" rel="noreferrer" title={`${c.login} · ${c.contributions}`} className="block">
                      {c.avatarUrl ? (
                        <img src={c.avatarUrl} alt={c.login} className="w-9 h-9 rounded-full border border-border hover:border-primary/50 transition-colors" />
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center font-mono text-xs">{c.login.slice(0, 2)}</span>
                      )}
                    </a>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
