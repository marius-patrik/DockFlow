import { GIT_DIFF_EVENT, type GitDiffSelection, pendingDiffHolder } from './git-diff-request';

export function requestGitDiff(selection: GitDiffSelection): void {
  pendingDiffHolder.current = selection;
  window.dispatchEvent(new CustomEvent<GitDiffSelection>(GIT_DIFF_EVENT, { detail: selection }));
}
