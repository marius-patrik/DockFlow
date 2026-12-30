import type { PullRequestSummary, UpdateDecision } from './update-pr-branches';

export function decideUpdate(
  pr: PullRequestSummary,
  repo: string,
  behindBy: number,
  force = false,
): UpdateDecision {
  if (pr.headRepo !== repo) return { action: 'skip', reason: 'fork head' };
  if (pr.headRef === 'dev' || pr.headRef === 'main')
    return { action: 'skip', reason: 'protected head, back-merge via PR' };
  if (!force && pr.draft) return { action: 'skip', reason: 'draft' };
  if (!force && pr.labels.includes('no-auto-update'))
    return { action: 'skip', reason: 'no-auto-update label' };
  if (behindBy <= 0) return { action: 'skip', reason: 'already up to date' };
  return { action: 'update' };
}
