import type { PullRequestSummary } from './update-pr-branches';
import { api } from './update-pr-branches-api';

export async function setNeedsRebaseLabel(pr: PullRequestSummary, needed: boolean): Promise<void> {
  const has = pr.labels.includes('needs-rebase');
  if (needed && !has) {
    await api(`/issues/${pr.number}/labels`, {
      method: 'POST',
      body: JSON.stringify({ labels: ['needs-rebase'] }),
    });
    await api(`/issues/${pr.number}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `Auto-rebase of \`${pr.headRef}\` onto \`${pr.baseRef}\` hit conflicts and was aborted. Resolve locally: \`git fetch origin && git rebase origin/${pr.baseRef}\`, or comment \`/rebase\` to retry. PRs merge only when up to date with their base.`,
      }),
    });
  } else if (!needed && has) {
    await api(`/issues/${pr.number}/labels/needs-rebase`, {
      method: 'DELETE',
    });
  }
}
