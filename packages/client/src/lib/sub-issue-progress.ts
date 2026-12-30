import type { SubIssueProgress } from '@dockflow/lib/github-issue-relations';

export function subIssueProgress(items: Array<{ state: string }>): SubIssueProgress {
  const total = items.length;
  const closed = items.filter((item) => item.state === 'closed').length;
  return { total, closed, percent: total === 0 ? 0 : Math.round((closed / total) * 100) };
}
