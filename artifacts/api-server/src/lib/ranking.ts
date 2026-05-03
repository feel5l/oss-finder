import type { GitHubRepo } from "./github";

const PERMISSIVE_LICENSES = new Set([
  "mit",
  "apache-2.0",
  "bsd-2-clause",
  "bsd-3-clause",
  "isc",
  "unlicense",
  "mpl-2.0",
]);

export function healthScore(repo: GitHubRepo): number {
  let score = 0;
  // Stars (log scale, max 35)
  const stars = repo.stargazers_count || 0;
  score += Math.min(35, Math.log10(stars + 1) * 9);
  // Recency of last push (max 25)
  if (repo.pushed_at) {
    const days = (Date.now() - new Date(repo.pushed_at).getTime()) / (1000 * 60 * 60 * 24);
    if (days < 30) score += 25;
    else if (days < 90) score += 20;
    else if (days < 180) score += 14;
    else if (days < 365) score += 8;
    else if (days < 730) score += 3;
  }
  // License (max 12)
  const lic = repo.license?.spdx_id?.toLowerCase();
  if (lic && PERMISSIVE_LICENSES.has(lic)) score += 12;
  else if (lic) score += 6;
  // Maturity (created date, max 8)
  if (repo.created_at) {
    const ageDays = (Date.now() - new Date(repo.created_at).getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > 365) score += 8;
    else if (ageDays > 180) score += 5;
    else if (ageDays > 60) score += 2;
  }
  // Issue ratio sanity (max 10) — fewer open issues per star is healthier
  if (stars > 0) {
    const ratio = (repo.open_issues_count || 0) / stars;
    if (ratio < 0.02) score += 10;
    else if (ratio < 0.05) score += 7;
    else if (ratio < 0.1) score += 4;
    else if (ratio < 0.25) score += 2;
  }
  // Topics + description (max 6)
  if ((repo.topics?.length ?? 0) >= 2) score += 3;
  if (repo.description && repo.description.length > 20) score += 3;
  // Penalty for archived (max 0)
  if (repo.archived) score = score * 0.4;
  return Math.round(Math.min(100, score));
}

const STOP_WORDS = new Set([
  "a","an","the","and","or","of","for","to","in","on","with","by","is","are","be","that","this","it","as","at","from",
  "i","my","want","need","build","create","make","using","use","app","tool","system","please","can","you","help",
  "أن","في","على","من","إلى","عن","مع","هذا","هذه","ما","لا","يا","هل","لي","لك","له","لها","نحن","انت","هو","هي","كم","كيف","ماذا","لماذا","متى","اين","اريد","احتاج",
]);

export function extractKeywords(goal: string): string[] {
  const tokens = goal
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+#./-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return Array.from(new Set(tokens)).slice(0, 8);
}

export function relevanceScoreHeuristic(repo: GitHubRepo, keywords: string[]): number {
  if (keywords.length === 0) return 50;
  const haystack = (
    (repo.description ?? "") +
    " " +
    repo.full_name +
    " " +
    (repo.topics ?? []).join(" ") +
    " " +
    (repo.language ?? "")
  ).toLowerCase();
  let hits = 0;
  for (const k of keywords) {
    if (haystack.includes(k)) hits += 1;
  }
  return Math.round((hits / keywords.length) * 100);
}
