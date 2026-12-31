import { gitOk } from './update-pr-branches-git-ok';

/**
 * Return the shared checkout to a clean state between PRs. One PR's
 * conflict, failed push or format residue must never poison the next
 * PR's checkout ("you need to resolve your current index first"
 * cascaded through a whole sweep, 2026-12-30).
 */
export function resetWorktree(): void {
  gitOk('rebase', '--abort');
  gitOk('merge', '--abort');
  gitOk('reset', '--hard', 'HEAD');
  gitOk('clean', '-fd');
}
