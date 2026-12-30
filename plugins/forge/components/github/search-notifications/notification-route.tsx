import type { GitHubRoute } from '../../../functions/github-route';

export function notificationRoute(item: {
  subjectType: string;
  subjectUrl: string | null;
  repoFullName: string;
}): GitHubRoute {
  const number = Number(item.subjectUrl?.split('/').pop());
  if (Number.isInteger(number) && number > 0) {
    if (item.subjectType === 'PullRequest')
      return { kind: 'pull', repo: item.repoFullName, number };
    if (item.subjectType === 'Issue') return { kind: 'issue', repo: item.repoFullName, number };
    if (item.subjectType === 'Discussion')
      return { kind: 'discussion', repo: item.repoFullName, number };
  }
  return { kind: 'repo', repo: item.repoFullName, tab: 'overview' };
}
