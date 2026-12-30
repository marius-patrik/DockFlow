import { type GitDiffSelection, pendingDiffHolder } from './git-diff-request';

export function consumePendingGitDiff(): GitDiffSelection | null {
  const selection = pendingDiffHolder.current;
  pendingDiffHolder.current = null;
  return selection;
}
