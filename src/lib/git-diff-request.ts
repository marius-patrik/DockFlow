/**
 * Pending diff request for the Git panel: the sidebar Source Control
 * view parks the selection here and opens the panel, which consumes it
 * on mount (or via the broadcast when already open) — same pattern as
 * the editor line-reveal request in lib/outline.ts. Split from
 * SourceControl so the sidebar can lazy-load that component.
 */
export interface GitDiffSelection {
  path: string;
  staged: boolean;
  untracked?: boolean;
}

export const GIT_DIFF_EVENT = 'dockflow:git-diff';
let pendingDiff: GitDiffSelection | null = null;

export function requestGitDiff(selection: GitDiffSelection): void {
  pendingDiff = selection;
  window.dispatchEvent(new CustomEvent<GitDiffSelection>(GIT_DIFF_EVENT, { detail: selection }));
}

export function consumePendingGitDiff(): GitDiffSelection | null {
  const selection = pendingDiff;
  pendingDiff = null;
  return selection;
}
