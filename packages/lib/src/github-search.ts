/**
 * Pure helpers for GitHub global search + notifications (parity slice 9,
 * .agents/requirements/github.md §11-12). Query construction, qualifier help,
 * saved-search persistence shape, notification grouping/filtering.
 * Server traffic lives in packages/server/src/github-search-notifications.ts.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const GITHUB_SEARCH_TYPES = [
  'code',
  'repositories',
  'issues',
  'pulls',
  'users',
  'orgs',
  'commits',
  'discussions',
] as const;
export type GitHubSearchType = (typeof GITHUB_SEARCH_TYPES)[number];

export const GITHUB_SEARCH_TYPE_LABELS: Record<GitHubSearchType, string> = {
  code: 'Code',
  repositories: 'Repositories',
  issues: 'Issues',
  pulls: 'Pull requests',
  users: 'Users',
  orgs: 'Organisations',
  commits: 'Commits',
  discussions: 'Discussions',
};

/**
 * Append the type qualifier GitHub search needs to split a shared
 * endpoint (issues/PRs share one, users/orgs share one). An explicit
 * qualifier the user typed always wins.
 */
export function buildSearchQuery(type: GitHubSearchType, query: string): string {
  const trimmed = query.trim();
  const has = (qualifier: string) => new RegExp(`(^|\\s)-?${qualifier}:`, 'i').test(trimmed);
  if ((type === 'issues' || type === 'pulls') && !has('type') && !has('is'))
    return `${trimmed} type:${type === 'issues' ? 'issue' : 'pr'}`;
  if (type === 'orgs' && !has('type')) return `${trimmed} type:org`;
  if (type === 'users' && !has('type')) return `${trimmed} type:user`;
  return trimmed;
}

export interface SearchQualifierHelp {
  qualifier: string;
  description: string;
  types: GitHubSearchType[] | 'all';
}

export const SEARCH_QUALIFIERS: SearchQualifierHelp[] = [
  { qualifier: 'repo:owner/name', description: 'Limit to one repository', types: 'all' },
  { qualifier: 'org:name', description: 'Limit to an organisation', types: 'all' },
  { qualifier: 'user:name', description: 'Limit to a user', types: 'all' },
  {
    qualifier: 'language:TypeScript',
    description: 'Language filter',
    types: ['code', 'repositories'],
  },
  { qualifier: 'path:packages/client/src/', description: 'Path contains', types: ['code'] },
  { qualifier: 'filename:package.json', description: 'Exact file name', types: ['code'] },
  { qualifier: 'extension:ts', description: 'File extension', types: ['code'] },
  { qualifier: 'stars:>100', description: 'Star count range', types: ['repositories'] },
  { qualifier: 'forks:>=10', description: 'Fork count range', types: ['repositories'] },
  { qualifier: 'topic:react', description: 'Repository topic', types: ['repositories'] },
  {
    qualifier: 'is:open / is:closed / is:merged / is:draft',
    description: 'State',
    types: ['issues', 'pulls'],
  },
  { qualifier: 'label:bug', description: 'Has label', types: ['issues', 'pulls'] },
  {
    qualifier: 'author:name',
    description: 'Opened by',
    types: ['issues', 'pulls', 'commits', 'discussions'],
  },
  { qualifier: 'assignee:name', description: 'Assigned to', types: ['issues', 'pulls'] },
  { qualifier: 'review-requested:name', description: 'Review requested from', types: ['pulls'] },
  { qualifier: 'mentions:name', description: 'Mentions user', types: ['issues', 'pulls'] },
  { qualifier: 'created:>2026-01-01', description: 'Created after date', types: 'all' },
  { qualifier: 'updated:<2026-01-01', description: 'Updated before date', types: 'all' },
  { qualifier: 'sort:updated-desc', description: 'Sort (also via sort picker)', types: 'all' },
  { qualifier: '"exact phrase"', description: 'Exact phrase match', types: 'all' },
  { qualifier: '-qualifier:value', description: 'Negate any qualifier', types: 'all' },
];

export function qualifiersForType(type: GitHubSearchType): SearchQualifierHelp[] {
  return SEARCH_QUALIFIERS.filter((entry) => entry.types === 'all' || entry.types.includes(type));
}

export interface SavedGitHubSearch {
  name: string;
  type: GitHubSearchType;
  query: string;
}

export const MAX_SAVED_SEARCHES = 50;

/** Validate untrusted saved-search JSON (localStorage). */
export function parseSavedSearches(raw: string | null): SavedGitHubSearch[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: SavedGitHubSearch[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { name, type, query } = entry as Record<string, unknown>;
      if (typeof name !== 'string' || typeof query !== 'string') continue;
      if (!(GITHUB_SEARCH_TYPES as readonly string[]).includes(type as string)) continue;
      const clean = {
        name: name.trim().slice(0, 80),
        type: type as GitHubSearchType,
        query: query.trim().slice(0, 256),
      };
      if (!clean.name || !clean.query) continue;
      const key = `${clean.type}:${clean.query.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(clean);
      if (result.length >= MAX_SAVED_SEARCHES) break;
    }
    return result;
  } catch (error) {
    ignoreCaughtError(
      'parse saved searches',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}

export function upsertSavedSearch(
  saved: SavedGitHubSearch[],
  next: SavedGitHubSearch,
): SavedGitHubSearch[] {
  const key = `${next.type}:${next.query.trim().toLowerCase()}`;
  return [
    { ...next, name: next.name.trim().slice(0, 80), query: next.query.trim().slice(0, 256) },
    ...saved.filter((entry) => `${entry.type}:${entry.query.trim().toLowerCase()}` !== key),
  ].slice(0, MAX_SAVED_SEARCHES);
}

export interface NotificationLike {
  id: string;
  unread: boolean;
  reason: string;
  updatedAt: string;
  subjectTitle: string;
  subjectType: string;
  repoFullName: string;
}

export type NotificationGroupBy = 'repo' | 'date' | 'none';

export function filterNotifications<T extends NotificationLike>(items: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) =>
    [item.subjectTitle, item.repoFullName, item.reason, item.subjectType]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

function dateBucket(iso: string, now: Date): string {
  const date = new Date(iso);
  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  if (days < 30) return 'This month';
  return 'Older';
}

export const DATE_BUCKET_ORDER = ['Today', 'Yesterday', 'This week', 'This month', 'Older'];

export function groupNotifications<T extends NotificationLike>(
  items: T[],
  groupBy: NotificationGroupBy,
  now = new Date(),
): Array<{ label: string; items: T[] }> {
  if (groupBy === 'none') return items.length ? [{ label: '', items }] : [];
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const label = groupBy === 'repo' ? item.repoFullName : dateBucket(item.updatedAt, now);
    const bucket = groups.get(label);
    if (bucket) bucket.push(item);
    else groups.set(label, [item]);
  }
  const entries = [...groups.entries()].map(([label, groupItems]) => ({
    label,
    items: groupItems,
  }));
  if (groupBy === 'date')
    entries.sort((a, b) => DATE_BUCKET_ORDER.indexOf(a.label) - DATE_BUCKET_ORDER.indexOf(b.label));
  else
    entries.sort((a, b) =>
      (b.items[0]?.updatedAt ?? '').localeCompare(a.items[0]?.updatedAt ?? ''),
    );
  return entries;
}

/** Parse a saved-notification id set (localStorage JSON array). */
export function parseSavedNotificationIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(parsed.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id))),
    ].slice(0, 500);
  } catch (error) {
    ignoreCaughtError(
      'parse saved notification ids',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
