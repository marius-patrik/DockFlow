import type { CommitOpKind, CommitOpTarget } from '@dockflow/lib/github-commit-ops';
import { isMergeCommit } from './is-merge-commit';

export function commitOpPullBody(kind: CommitOpKind, target: CommitOpTarget): string {
  const lines =
    kind === 'revert'
      ? [
          `Reverts commit ${target.sha} ("${target.subject}") on \`${target.baseBranch}\`.`,
          '',
          'Created from the Dockflow Repository panel: the server cloned the',
          'repository, ran `git revert`, pushed this branch and opened this PR.',
        ]
      : [
          `Cherry-picks commit ${target.sha} ("${target.subject}") onto \`${target.baseBranch}\`.`,
          '',
          'Created from the Dockflow Repository panel: the server cloned the',
          'repository, ran `git cherry-pick -x`, pushed this branch and opened',
          'this PR. The `-x` trailer records the source commit.',
        ];
  if (isMergeCommit(target.parentCount)) {
    lines.push(
      '',
      `The source commit is a merge commit, so mainline parent 1 was used (\`-m 1\`).`,
      'Check that this is the side of the merge you intended to keep.',
    );
  }
  return lines.join('\n');
}
