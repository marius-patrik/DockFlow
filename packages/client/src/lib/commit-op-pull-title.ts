import type { CommitOpKind } from '@dockflow/lib/github-commit-ops';

export function commitOpPullTitle(kind: CommitOpKind, subject: string): string {
  return kind === 'revert' ? `Revert "${subject}"` : `Cherry-pick "${subject}"`;
}
