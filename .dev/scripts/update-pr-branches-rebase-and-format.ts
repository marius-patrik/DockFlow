import { existsSync } from 'node:fs';
import { formattableFiles } from './formattable-files';
import type { PullRequestSummary } from './update-pr-branches';
import { biomeFormat } from './update-pr-branches-biome-format';
import { git } from './update-pr-branches-git';
import { gitOk } from './update-pr-branches-git-ok';
import { resetWorktree } from './update-pr-branches-reset-worktree';
import { setNeedsRebaseLabel } from './update-pr-branches-set-needs-rebase-label';

/** Rebase (when behind) + format + bot push one PR. Returns a report line. */
export async function rebaseAndFormat(pr: PullRequestSummary, behind: number): Promise<string> {
  resetWorktree();
  git('fetch', 'origin', pr.headRef, pr.baseRef);
  git('checkout', '-B', pr.headRef, `origin/${pr.headRef}`);
  if (behind > 0 && !gitOk('rebase', `origin/${pr.baseRef}`)) {
    resetWorktree();
    await setNeedsRebaseLabel(pr, true);
    return `#${pr.number} CONFLICT rebasing onto ${pr.baseRef} (behind ${behind}), aborted`;
  }
  const changed = git('diff', '--name-only', `origin/${pr.baseRef}...HEAD`)
    .split('\n')
    .filter(Boolean);
  const failed = biomeFormat(formattableFiles(changed, (path) => existsSync(path)));
  let formatted = false;
  if (git('status', '--porcelain')) {
    git('add', '-A');
    git('commit', '-m', 'style: biome format (bot)');
    formatted = true;
  }
  if (git('rev-parse', 'HEAD') === pr.headSha) {
    await setNeedsRebaseLabel(pr, false);
    return `#${pr.number} already up to date and formatted`;
  }
  git('push', `--force-with-lease=${pr.headRef}:${pr.headSha}`, 'origin', `HEAD:${pr.headRef}`);
  await setNeedsRebaseLabel(pr, false);
  const parts = [
    behind > 0 ? `rebased onto ${pr.baseRef} (was behind ${behind})` : 'up to date',
    formatted ? 'bot format commit' : 'no format changes',
  ];
  if (failed.length) parts.push(`format failed: ${failed.join(', ')}`);
  return `#${pr.number} ${parts.join('; ')}`;
}
