import {
  GIT_DIFF_EVENT,
  type GitDiffSelection,
  pendingDiffHolder,
} from '@dockflow/plugin-git/functions/git-diff-request';

export function requestGitDiff(selection: GitDiffSelection): void {
  pendingDiffHolder.current = selection;
  window.dispatchEvent(new CustomEvent<GitDiffSelection>(GIT_DIFF_EVENT, { detail: selection }));
}
