import { useState, useMemo } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Search as SearchIcon, Star, GitFork, Circle, ExternalLink, Sparkles, Loader2, Cpu, Filter, Calendar, Award } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useSearchProjects, useGetRecentSearches, useStartInstall, getListInstallsQueryKey, getGetRecentSearchesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ScoreGauge } from "@/components/ScoreGauge";
import { useUI, detectAndMaybeSetLang } from "@/lib/ui-store";
import { t, examplesAr, examplesEn } from "@/lib/i18n";

type Sort = "relevance" | "stars" | "recent" | "health";

export default function SearchPage() {
  const { lang } = useUI();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const [goal, setGoal] = useState("");
  const [language, setLanguage] = useState("");
  const [license, setLicense] = useState("");
  const [minStars, setMinStars] = useState<number | "">("");
  const [sort, setSort] = useState<Sort>("relevance");
  const [installingFor, setInstallingFor] = useState<string | null>(null);

  const search = useSearchProjects();
  const recent = useGetRecentSearches({ query: { staleTime: 30000, queryKey: getGetRecentSearchesQueryKey() } });
  const startInstall = useStartInstall();

  const examples = lang === "ar" ? examplesAr : examplesEn;
  const data = search.data;

  const sorted = useMemo(() => {
    if (!data?.results) return [];
    const arr = [...data.results];
    switch (sort) {
      case "stars": arr.sort((a, b) => b.stars - a.stars); break;
      case "recent": arr.sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? "")); break;
      case "health": arr.sort((a, b) => b.healthScore - a.healthScore); break;
      default: arr.sort((a, b) => b.finalScore - a.finalScore);
    }
    return arr;
  }, [data, sort]);

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!goal.trim()) return;
    detectAndMaybeSetLang(goal);
    search.mutate({
      data: {
        goal: goal.trim(),
        language: language || null,
        license: license || null,
        minStars: minStars === "" ? null : Number(minStars),
        useAI: true,
      },
    });
  }

  async function install(p: { owner: string; name: string; defaultBranch?: string | null }) {
    setInstallingFor(`${p.owner}/${p.name}`);
    try {
      const inst = await startInstall.mutateAsync({
        data: { owner: p.owner, repo: p.name, branch: p.defaultBranch ?? null, autoRun: false, searchId: data?.searchId ?? null },
      });
      qc.invalidateQueries({ queryKey: getListInstallsQueryKey() });
      navigate(`/installs/${inst.id}`);
    } finally {
      setInstallingFor(null);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono uppercase tracking-wider mb-4">
          <Sparkles className="w-3 h-3" /> AI-ranked · auto-installable
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-3 leading-[1.1]">
          {t("appName", lang)}
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto">{t("tagline", lang)}</p>
      </div>

      <form onSubmit={submit} className="max-w-3xl mx-auto">
        <div className="relative" data-testid="search-input-wrapper">
          <SearchIcon className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={goal}
            onChange={(e) => { setGoal(e.target.value); detectAndMaybeSetLang(e.target.value); }}
            placeholder={t("searchPlaceholder", lang)}
            className="w-full ps-12 pe-32 py-4 rounded-lg bg-card border border-border text-base focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition"
            data-testid="input-search"
          />
          <button
            type="submit"
            disabled={search.isPending || !goal.trim()}
            className="absolute end-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition"
            data-testid="button-search"
          >
            {search.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <SearchIcon className="w-4 h-4" />}
            {search.isPending ? t("searching", lang) : t("search", lang)}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider me-1">{t("examples", lang)}:</span>
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => { setGoal(ex); detectAndMaybeSetLang(ex); }}
              className="text-xs px-2.5 py-1 rounded border border-border hover:border-primary/50 hover:text-primary transition"
              data-testid={`example-${ex.slice(0, 12)}`}
            >
              {ex}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder={t("language", lang)} className="px-2 py-1 rounded bg-card border border-border w-28" />
          <input value={license} onChange={(e) => setLicense(e.target.value)} placeholder={t("license", lang)} className="px-2 py-1 rounded bg-card border border-border w-28" />
          <input type="number" value={minStars} onChange={(e) => setMinStars(e.target.value === "" ? "" : Number(e.target.value))} placeholder={t("minStars", lang)} className="px-2 py-1 rounded bg-card border border-border w-28" />
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="px-2 py-1 rounded bg-card border border-border" data-testid="select-sort">
            <option value="relevance">{t("sortRelevance", lang)}</option>
            <option value="stars">{t("sortStars", lang)}</option>
            <option value="recent">{t("sortRecent", lang)}</option>
            <option value="health">{t("sortHealth", lang)}</option>
          </select>
        </div>
      </form>

      {search.isError && (
        <div className="max-w-3xl mx-auto mt-6 p-4 rounded border border-destructive/40 bg-destructive/10 text-sm text-destructive">
          {String((search.error as Error)?.message ?? "Error")}
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8">
        <section>
          {!data && !search.isPending && (
            <EmptyHero lang={lang} recent={recent.data ?? []} onPick={(g) => { setGoal(g); detectAndMaybeSetLang(g); }} />
          )}
          {search.isPending && (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-32 rounded-lg border border-border bg-card animate-pulse" />
              ))}
            </div>
          )}
          {data && (
            <>
              {data.rationale && (
                <div className="mb-4 p-4 rounded-lg border border-accent/30 bg-accent/5">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-accent font-mono mb-1">
                    <Cpu className="w-3.5 h-3.5" /> {t("rationale", lang)}
                  </div>
                  <p className="text-sm text-foreground/90">{data.rationale}</p>
                </div>
              )}
              <div className="text-xs text-muted-foreground font-mono mb-3">
                {sorted.length} results · keywords: {data.keywords.join(", ")}
              </div>
              <div className="grid gap-3">
                {sorted.map((p, idx) => (
                  <motion.div
                    key={p.fullName}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.025, 0.5) }}
                    className="group rounded-lg border border-border bg-card p-5 hover:border-primary/40 transition-colors"
                    data-testid={`card-repo-${p.fullName}`}
                  >
                    <div className="flex items-start gap-5">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link href={`/repo/${p.owner}/${p.name}`} className="text-base font-semibold hover:text-primary transition-colors">
                            {p.fullName}
                          </Link>
                          {p.archived && <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-destructive/10 text-destructive">{t("archived", lang)}</span>}
                          {p.license && <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">{p.license}</span>}
                          {p.language && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-chart-3/10 text-chart-3">{p.language}</span>}
                        </div>
                        {p.description && <p className="text-sm text-muted-foreground mt-1.5 line-clamp-2">{p.description}</p>}
                        {p.aiVerdict && (
                          <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-accent">
                            <Sparkles className="w-3 h-3" /> {p.aiVerdict}
                          </div>
                        )}
                        <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground font-mono">
                          <span className="inline-flex items-center gap-1"><Star className="w-3 h-3" /> {p.stars.toLocaleString()}</span>
                          <span className="inline-flex items-center gap-1"><GitFork className="w-3 h-3" /> {p.forks.toLocaleString()}</span>
                          <span className="inline-flex items-center gap-1"><Circle className="w-3 h-3" /> {p.openIssues.toLocaleString()}</span>
                          {p.pushedAt && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {formatDistanceToNow(new Date(p.pushedAt), { addSuffix: true })}
                            </span>
                          )}
                          {p.topics.slice(0, 3).map((tp) => (
                            <span key={tp} className="px-1.5 py-0.5 rounded bg-secondary/60 text-[10px]">#{tp}</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <ScoreGauge value={p.healthScore} label={t("health", lang)} color="primary" />
                        <ScoreGauge value={p.relevanceScore} label={t("relevance", lang)} color="accent" />
                        <div className="flex flex-col items-stretch gap-2 min-w-[140px]">
                          <button
                            onClick={() => install(p)}
                            disabled={!!installingFor || !p.installable}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50 transition"
                            data-testid={`button-install-${p.fullName}`}
                          >
                            {installingFor === `${p.owner}/${p.name}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                            {installingFor === `${p.owner}/${p.name}` ? t("installing", lang) : t("install", lang)}
                          </button>
                          <Link
                            href={`/repo/${p.owner}/${p.name}`}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-border text-sm hover-elevate"
                            data-testid={`button-details-${p.fullName}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> {t("details", lang)}
                          </Link>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </>
          )}
        </section>

        <aside className="space-y-6">
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-3">{t("recentSearches", lang)}</div>
            {(recent.data ?? []).length === 0 ? (
              <div className="text-xs text-muted-foreground">—</div>
            ) : (
              <ul className="space-y-2">
                {(recent.data ?? []).slice(0, 8).map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => { setGoal(r.goal); detectAndMaybeSetLang(r.goal); }}
                      className="w-full text-start group"
                      data-testid={`recent-${r.id}`}
                    >
                      <div className="text-sm group-hover:text-primary transition-colors line-clamp-1">{r.goal}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{r.resultCount} results</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function EmptyHero({ lang, recent, onPick }: { lang: "ar" | "en"; recent: Array<{ goal: string; id: string }>; onPick: (g: string) => void }) {
  return (
    <div className="rounded-xl border border-dashed border-border p-12 text-center bg-card/40">
      <div className="text-base font-semibold mb-1">{t("noResults", lang)}</div>
      <div className="text-sm text-muted-foreground mb-6">{t("startQuery", lang)}</div>
      {recent.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {recent.slice(0, 5).map((r) => (
            <button key={r.id} onClick={() => onPick(r.goal)} className="text-xs px-2 py-1 rounded border border-border hover-elevate">
              {r.goal}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
