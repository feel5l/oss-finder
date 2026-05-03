const GITHUB_API = "https://api.github.com";

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "oss-finder-app",
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string; avatar_url: string };
  description: string | null;
  html_url: string;
  homepage: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  subscribers_count?: number;
  open_issues_count: number;
  language: string | null;
  license: { spdx_id: string | null; name: string } | null;
  topics?: string[];
  pushed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  default_branch: string | null;
  archived: boolean;
}

export async function searchRepos(q: string, perPage = 30): Promise<GitHubRepo[]> {
  const url = `${GITHUB_API}/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${perPage}`;
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub search failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as { items?: GitHubRepo[] };
  return data.items ?? [];
}

export async function getRepo(owner: string, repo: string): Promise<GitHubRepo> {
  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`GitHub repo fetch failed (${res.status})`);
  return (await res.json()) as GitHubRepo;
}

export async function getReadme(owner: string, repo: string): Promise<{ content: string; encoding: string }> {
  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/readme`, { headers: authHeaders() });
  if (!res.ok) {
    if (res.status === 404) return { content: "", encoding: "utf-8" };
    throw new Error(`README fetch failed (${res.status})`);
  }
  const data = (await res.json()) as { content: string; encoding: string };
  if (data.encoding === "base64") {
    return { content: Buffer.from(data.content, "base64").toString("utf-8"), encoding: "utf-8" };
  }
  return { content: data.content, encoding: data.encoding };
}

export async function getContributors(
  owner: string,
  repo: string,
): Promise<Array<{ login: string; avatar_url: string; contributions: number; html_url: string }>> {
  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/contributors?per_page=12&anon=false`,
    { headers: authHeaders() },
  );
  if (!res.ok) return [];
  return (await res.json()) as Array<{ login: string; avatar_url: string; contributions: number; html_url: string }>;
}

export async function getLatestRelease(
  owner: string,
  repo: string,
): Promise<{ tag_name: string; name: string | null; published_at: string | null; html_url: string } | null> {
  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/releases/latest`, { headers: authHeaders() });
  if (!res.ok) return null;
  return (await res.json()) as { tag_name: string; name: string | null; published_at: string | null; html_url: string };
}
