/**
 * Pure helpers for GitHub discovery (Repository parity slice 23,
 * .agents/notes/requirements/github.md §2): Explore/trending/topics/marketplace
 * queries, repository-import source validation, social-preview URL,
 * and pinned-item selection rules. Server + client share these;
 * unit-tested in .dev/tests/unit/github-discovery.test.ts.
 */

export type TrendingWindow = 'day' | 'week' | 'month';

export const TRENDING_WINDOWS: Array<{ id: TrendingWindow; label: string; days: number }> = [
  { id: 'day', label: 'Today', days: 1 },
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'This month', days: 30 },
];

/**
 * Search query approximating github.com/trending. GitHub exposes no
 * trending API (stars gained in the window is not queryable), so this
 * is repositories created inside the window, ranked by stars — the
 * UI states that plainly.
 */
export function trendingQuery(
  window: TrendingWindow,
  language: string | undefined,
  now: Date,
): string {
  const days = TRENDING_WINDOWS.find((entry) => entry.id === window)?.days ?? 7;
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const date = since.toISOString().slice(0, 10);
  const parts = [`created:>${date}`, 'stars:>10'];
  const lang = language?.trim();
  if (lang) parts.push(`language:${JSON.stringify(lang)}`);
  return parts.join(' ');
}

/** Marketplace categories mapped to repository-search queries. GitHub
 * has no Marketplace API; Actions listings are repositories carrying
 * the github-action topic, which is how the marketplace indexes them. */
export const MARKETPLACE_CATEGORIES: Array<{ id: string; label: string; query: string }> = [
  { id: 'actions', label: 'GitHub Actions', query: 'topic:github-action' },
  { id: 'ci', label: 'Continuous integration', query: 'topic:github-action topic:ci' },
  { id: 'deployment', label: 'Deployment', query: 'topic:github-action topic:deployment' },
  { id: 'security', label: 'Security', query: 'topic:github-action topic:security' },
  { id: 'code-quality', label: 'Code quality', query: 'topic:github-action topic:code-quality' },
  { id: 'apps', label: 'Apps & integrations', query: 'topic:github-app' },
];

export function marketplaceQuery(category: string, search: string | undefined): string {
  const base =
    MARKETPLACE_CATEGORIES.find((entry) => entry.id === category)?.query ?? 'topic:github-action';
  const term = search?.trim().replace(/\s+/g, ' ');
  return term ? `${base} ${term} in:name,description` : base;
}

/** Normalise a topic name to GitHub's topic rules. */
export function normaliseTopic(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function topicSearchQuery(topic: string): string {
  return `topic:${normaliseTopic(topic)}`;
}

/** OpenGraph social-preview image URL for a repository. */
export function socialPreviewUrl(owner: string, repo: string): string {
  return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

/** True for hostnames/IPs that must never be fetched server-side. */
export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd'))
    return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export interface ImportSource {
  url: string;
  hostname: string;
  suggestedName: string;
}

/**
 * Validate an external git source URL for repository import. HTTPS
 * only, no embedded credentials (they travel via askpass env), no
 * private hosts, default port only. Returns null + reason via throw
 * message in `parseImportSourceOrThrow` callers; here null = invalid.
 */
export function parseImportSource(raw: string): ImportSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  if (!url.hostname.includes('.') || isPrivateHostname(url.hostname)) return null;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const last = decodeURIComponent(segments[segments.length - 1] ?? '');
  const suggestedName = last
    .replace(/\.git$/i, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  if (!suggestedName || suggestedName === '.' || suggestedName === '..') return null;
  url.search = '';
  url.hash = '';
  return { url: url.toString(), hostname: url.hostname, suggestedName };
}

/** Pinned-item selection rules (max six, public repos/gists). */
export const MAX_PINNED_ITEMS = 6;

export function validatePinnedSelection(ids: string[]): { ok: boolean; reason: string | null } {
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) return { ok: false, reason: 'Duplicate pinned items.' };
  if (ids.length > MAX_PINNED_ITEMS)
    return { ok: false, reason: `At most ${MAX_PINNED_ITEMS} items can be pinned.` };
  return { ok: true, reason: null };
}
