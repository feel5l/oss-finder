import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, searchesTable } from "@workspace/db";
import { SearchProjectsBody, GetSearchParams, GetRepoDetailsParams, GetRepoReadmeParams } from "@workspace/api-zod";
import { searchRepos, getRepo, getReadme, getContributors, getLatestRelease, type GitHubRepo } from "../lib/github";
import { healthScore, extractKeywords, relevanceScoreHeuristic } from "../lib/ranking";
import { getOpenAI } from "../lib/openai-client";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function buildQuery(goal: string, opts: { language?: string | null; license?: string | null; minStars?: number | null }, keywords: string[], keywordLimit: number): string {
  const parts: string[] = [];
  if (keywords.length) parts.push(keywords.slice(0, keywordLimit).join(" "));
  else parts.push(goal.slice(0, 80));
  if (opts.language) parts.push(`language:${opts.language}`);
  if (opts.license) parts.push(`license:${opts.license}`);
  if (opts.minStars) parts.push(`stars:>=${opts.minStars}`);
  parts.push("archived:false");
  return parts.join(" ");
}

async function searchWithFallback(
  goal: string,
  opts: { language?: string | null; license?: string | null; minStars?: number | null },
  keywords: string[],
): Promise<GitHubRepo[]> {
  // GitHub treats space-separated terms as required AND across name/desc/readme.
  // Too many keywords -> 0 results. Try progressively shorter keyword sets.
  const limits = [Math.min(5, keywords.length || 1), 3, 2, 1].filter((n, i, a) => n > 0 && a.indexOf(n) === i);
  for (const limit of limits) {
    const q = buildQuery(goal, opts, keywords, limit);
    const repos = await searchRepos(q, 30);
    if (repos.length > 0) return repos;
  }
  return [];
}

interface RankedProject {
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks: number;
  openIssues: number;
  language: string | null;
  license: string | null;
  topics: string[];
  pushedAt: string | null;
  createdAt: string | null;
  archived: boolean;
  healthScore: number;
  relevanceScore: number;
  finalScore: number;
  aiVerdict: string | null;
  installable: boolean;
  defaultBranch: string | null;
}

function toRanked(repo: GitHubRepo, relevance: number, verdict: string | null): RankedProject {
  const health = healthScore(repo);
  const finalScore = Math.round(0.55 * relevance + 0.45 * health);
  return {
    fullName: repo.full_name,
    owner: repo.owner.login,
    name: repo.name,
    description: repo.description,
    url: repo.html_url,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    openIssues: repo.open_issues_count,
    language: repo.language,
    license: repo.license?.spdx_id ?? null,
    topics: repo.topics ?? [],
    pushedAt: repo.pushed_at,
    createdAt: repo.created_at,
    archived: repo.archived,
    healthScore: health,
    relevanceScore: relevance,
    finalScore,
    aiVerdict: verdict,
    installable: !repo.archived,
    defaultBranch: repo.default_branch,
  };
}

async function aiRank(goal: string, repos: GitHubRepo[]): Promise<{ rationale: string | null; scores: Map<string, { score: number; verdict: string }> }> {
  const ai = getOpenAI();
  const scores = new Map<string, { score: number; verdict: string }>();
  if (!ai || repos.length === 0) return { rationale: null, scores };
  const candidates = repos.slice(0, 20).map((r) => ({
    full_name: r.full_name,
    description: (r.description ?? "").slice(0, 220),
    language: r.language,
    topics: (r.topics ?? []).slice(0, 6),
    stars: r.stargazers_count,
  }));
  try {
    const completion = await ai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 4096,
      messages: [
        {
          role: "system",
          content:
            "You evaluate open-source GitHub repositories against a user goal. Return JSON only with: {\"rationale\":\"1-2 sentence summary in the user's language\",\"items\":[{\"full_name\":\"...\",\"score\":0-100,\"verdict\":\"≤12 word verdict in user's language\"}]}. Score=how well it matches the goal. Lower scores for archived/dead/unrelated. Verdict is concrete fit or fail reason.",
        },
        {
          role: "user",
          content: `Goal: ${goal}\n\nCandidates:\n${JSON.stringify(candidates)}`,
        },
      ],
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(raw) as { rationale?: string; items?: Array<{ full_name: string; score: number; verdict: string }> };
    for (const it of parsed.items ?? []) {
      if (it && typeof it.full_name === "string") {
        scores.set(it.full_name, { score: Math.max(0, Math.min(100, Math.round(it.score))), verdict: String(it.verdict ?? "").slice(0, 140) });
      }
    }
    return { rationale: parsed.rationale ?? null, scores };
  } catch (e) {
    logger.warn({ err: (e as Error).message }, "AI rank failed");
    return { rationale: null, scores };
  }
}

router.post("/search", async (req, res) => {
  try {
    const body = SearchProjectsBody.parse(req.body);
    const keywords = extractKeywords(body.goal);
    const repos = await searchWithFallback(
      body.goal,
      { language: body.language, license: body.license, minStars: body.minStars },
      keywords,
    );

    let rationale: string | null = null;
    let aiScores = new Map<string, { score: number; verdict: string }>();
    if (body.useAI !== false) {
      const aiOut = await aiRank(body.goal, repos);
      rationale = aiOut.rationale;
      aiScores = aiOut.scores;
    }

    const ranked: RankedProject[] = repos.map((r) => {
      const ai = aiScores.get(r.full_name);
      const heuristic = relevanceScoreHeuristic(r, keywords);
      const relevance = ai ? Math.round(0.7 * ai.score + 0.3 * heuristic) : heuristic;
      return toRanked(r, relevance, ai?.verdict ?? null);
    });
    ranked.sort((a, b) => b.finalScore - a.finalScore);

    const [saved] = await db
      .insert(searchesTable)
      .values({ goal: body.goal, keywords, rationale, resultsJson: JSON.stringify(ranked) })
      .returning();

    res.json({
      searchId: saved.id,
      goal: saved.goal,
      keywords,
      rationale,
      results: ranked,
      createdAt: saved.createdAt.toISOString(),
    });
  } catch (e) {
    logger.error({ err: (e as Error).message }, "search failed");
    res.status(500).json({ error: (e as Error).message });
  }
});

router.get("/search/recent", async (_req, res) => {
  const rows = await db.select().from(searchesTable).orderBy(desc(searchesTable.createdAt)).limit(20);
  res.json(
    rows.map((r) => {
      let count = 0;
      try { count = (JSON.parse(r.resultsJson) as unknown[]).length; } catch {}
      return { id: r.id, goal: r.goal, resultCount: count, createdAt: r.createdAt.toISOString() };
    }),
  );
});

router.get("/search/:searchId", async (req, res) => {
  try {
    const { searchId } = GetSearchParams.parse({ searchId: req.params.searchId });
    const [row] = await db.select().from(searchesTable).where(eq(searchesTable.id, searchId));
    if (!row) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json({
      searchId: row.id,
      goal: row.goal,
      keywords: row.keywords,
      rationale: row.rationale,
      results: JSON.parse(row.resultsJson),
      createdAt: row.createdAt.toISOString(),
    });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.get("/repos/:owner/:repo", async (req, res) => {
  try {
    const { owner, repo } = GetRepoDetailsParams.parse({ owner: req.params.owner, repo: req.params.repo });
    const [r, contributors, latest] = await Promise.all([
      getRepo(owner, repo),
      getContributors(owner, repo),
      getLatestRelease(owner, repo),
    ]);
    res.json({
      fullName: r.full_name,
      description: r.description,
      url: r.html_url,
      homepage: r.homepage,
      stars: r.stargazers_count,
      forks: r.forks_count,
      watchers: r.watchers_count,
      openIssues: r.open_issues_count,
      subscribersCount: r.subscribers_count ?? null,
      license: r.license?.spdx_id ?? null,
      language: r.language,
      topics: r.topics ?? [],
      pushedAt: r.pushed_at,
      createdAt: r.created_at,
      defaultBranch: r.default_branch,
      archived: r.archived,
      healthScore: healthScore(r),
      contributors: contributors.map((c) => ({ login: c.login, avatarUrl: c.avatar_url, contributions: c.contributions, url: c.html_url })),
      latestRelease: latest
        ? { tag: latest.tag_name, name: latest.name, publishedAt: latest.published_at, url: latest.html_url }
        : null,
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.get("/repos/:owner/:repo/readme", async (req, res) => {
  try {
    const { owner, repo } = GetRepoReadmeParams.parse({ owner: req.params.owner, repo: req.params.repo });
    const r = await getReadme(owner, repo);
    res.json(r);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
