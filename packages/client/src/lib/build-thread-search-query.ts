import type { ThreadFilters } from '@dockflow/lib/github-thread-discovery';

function qualifier(name: string, value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return /\s/.test(trimmed) ? `${name}:"${trimmed.replaceAll('"', '')}"` : `${name}:${trimmed}`;
}

/** Compile structured filters + raw syntax into one search query. */
export function buildThreadSearchQuery(filters: ThreadFilters): string {
  const parts = [
    `repo:${filters.owner}/${filters.repo}`,
    filters.kind === 'issue' ? 'is:issue' : 'is:pr',
  ];
  if (filters.state !== 'all') parts.push(`is:${filters.state}`);
  for (const part of [
    qualifier('label', filters.label),
    qualifier('assignee', filters.assignee),
    qualifier('author', filters.author),
    qualifier('mentions', filters.mentioned),
    qualifier('milestone', filters.milestone),
    filters.kind === 'pull' ? qualifier('review-requested', filters.reviewer) : null,
  ]) {
    if (part) parts.push(part);
  }
  if (filters.kind === 'pull' && filters.draft !== undefined) {
    parts.push(`draft:${filters.draft}`);
  }
  if (filters.kind === 'pull' && filters.merged !== undefined) {
    parts.push(filters.merged ? 'is:merged' : 'is:unmerged');
  }
  const raw = filters.query?.trim();
  if (raw) parts.push(raw);
  return parts.join(' ');
}
