import { branchNameForCommitOp } from '@dockflow/lib/branch-name-for-commit-op';
import type { CommitOpTarget } from '@dockflow/lib/github-commit-ops';
import { isMergeCommit } from '@dockflow/lib/is-merge-commit';

/** Manual revert guidance, mirroring the server-side flow. */
export function revertGuidance(target: CommitOpTarget): string[] {
  const mainline = isMergeCommit(target.parentCount) ? ' -m 1' : '';
  return [
    `git fetch origin`,
    `git switch ${target.baseBranch} && git pull --ff-only`,
    `git switch -c ${branchNameForCommitOp('revert', target.sha, target.subject)}`,
    `git revert --no-edit${mainline} ${target.sha}`,
    '# On conflict: edit the marked files, then',
    'git add <resolved-files> && git revert --continue',
    '# …or abandon the attempt with: git revert --abort',
    `git push -u origin ${branchNameForCommitOp('revert', target.sha, target.subject)}`,
    `# Then open a pull request into ${target.baseBranch}.`,
  ];
}
