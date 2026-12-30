import type { CommitOpKind, CommitOpTarget } from '@dockflow/lib/github-commit-ops';
import { shortSha } from './short-sha';

/** Plain-language conflict report for the dialog / MCP caller. */
export function commitOpConflictMessage(
  kind: CommitOpKind,
  target: CommitOpTarget,
  conflictedFiles: string[],
): string {
  const verb = kind === 'revert' ? 'Reverting' : 'Cherry-picking';
  const files = conflictedFiles.length ? ` Conflicting files: ${conflictedFiles.join(', ')}.` : '';
  return (
    `${verb} ${shortSha(target.sha)} onto ${target.baseBranch} conflicts, so no branch or PR was created.${files} ` +
    'Resolve it locally with the guidance in the commit dialog, or pick a different target branch.'
  );
}
