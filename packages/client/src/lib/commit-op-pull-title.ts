import type { CommitOpKind } from './github-commit-ops';

export function commitOpPullTitle(kind: CommitOpKind, subject: string): string {
  return kind === 'revert' ? `Revert "${subject}"` : `Cherry-pick "${subject}"`;
}
