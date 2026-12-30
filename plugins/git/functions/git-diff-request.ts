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

export const pendingDiffHolder: { current: GitDiffSelection | null } = { current: null };

export function requestGitDiff(selection: GitDiffSelection): void {
  pendingDiffHolder.current = selection;
  window.dispatchEvent(new CustomEvent<GitDiffSelection>(GIT_DIFF_EVENT, { detail: selection }));
}
export { consumePendingGitDiff } from '../../../packages/client/src/lib/consume-pending-git-diff';
