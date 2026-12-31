import type { LinkedPullRequest } from '@dockflow/lib/github-issue-relations';

/**
 * Normalise raw timeline cross-reference / connected nodes into a
 * deduped, newest-first linked-PR list. Nodes that are issues (not
 * PRs) or malformed are dropped.
 */
export function normaliseLinkedPullRequests(
  nodes: Array<{
    createdAt?: string | null;
    source?: {
      __typename?: string;
      number?: number | undefined;
      title?: string;
      state?: string | undefined;
      merged?: boolean;
      url?: string;
      repository?: { nameWithOwner?: string } | null;
    } | null;
    subject?: {
      __typename?: string;
      number?: number | undefined;
      title?: string;
      state?: string | undefined;
      merged?: boolean;
      url?: string;
      repository?: { nameWithOwner?: string } | null;
    } | null;
  } | null>,
): LinkedPullRequest[] {
  const byKey = new Map<string, { pr: LinkedPullRequest; createdAt: string }>();
  for (const node of nodes) {
    const candidate = node?.source ?? node?.subject;
    if (!candidate || candidate.__typename !== 'PullRequest') continue;
    const fullName = candidate.repository?.nameWithOwner ?? '';
    const [owner, repo] = fullName.split('/');
    if (!owner || !repo || !candidate.number) continue;
    const key = `${fullName}#${candidate.number}`;
    const createdAt = node?.createdAt ?? '';
    const existing = byKey.get(key);
    if (existing && existing.createdAt >= createdAt) continue;
    byKey.set(key, {
      createdAt,
      pr: {
        owner,
        repo,
        number: candidate.number,
        title: candidate.title ?? '',
        state: (candidate.state ?? 'OPEN').toLowerCase(),
        merged: candidate.merged ?? false,
        url: candidate.url ?? `https://github.com/${fullName}/pull/${candidate.number}`,
      },
    });
  }
  return [...byKey.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((entry) => entry.pr);
}
