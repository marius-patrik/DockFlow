import {
  type GitDiffSelection,
  pendingDiffHolder,
} from '@dockflow/plugin-git/functions/git-diff-request';

export function consumePendingGitDiff(): GitDiffSelection | null {
  const selection = pendingDiffHolder.current;
  pendingDiffHolder.current = null;
  return selection;
}
