import { branchNameForCommitOp } from '@dockflow/lib/branch-name-for-commit-op';
import type { CommitOpTarget } from '@dockflow/lib/github-commit-ops';
import { isMergeCommit } from '@dockflow/lib/is-merge-commit';

/**
 * Manual cherry-pick guidance shown in the commit dialog: the exact
 * local commands for doing it by hand (or resolving it when the
 * server-side attempt conflicts), including merge-commit and
 * empty-commit handling.
 */
export function cherryPickGuidance(target: CommitOpTarget): string[] {
  const mainline = isMergeCommit(target.parentCount) ? ' -m 1' : '';
  const steps = [
    `git fetch origin`,
    `git switch ${target.baseBranch} && git pull --ff-only`,
    `git switch -c ${branchNameForCommitOp('cherry-pick', target.sha, target.subject)}`,
    `git cherry-pick -x${mainline} ${target.sha}`,
  ];
  if (isMergeCommit(target.parentCount)) {
    steps.push(
      '# Merge commit: -m 1 picks the mainline parent; use -m 2 to take the other side instead.',
    );
  }
  steps.push(
    '# On conflict: edit the marked files, then',
    'git add <resolved-files> && git cherry-pick --continue',
    '# …or abandon the attempt with: git cherry-pick --abort',
    '# If git says the commit is empty, it is already on this branch:',
    'git cherry-pick --skip',
    `git push -u origin ${branchNameForCommitOp('cherry-pick', target.sha, target.subject)}`,
    `# Then open a pull request into ${target.baseBranch}.`,
  );
  return steps;
}
