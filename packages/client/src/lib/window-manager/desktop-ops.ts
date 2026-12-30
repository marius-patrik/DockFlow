/**
 * Desktop operations (slice 5): sticky windows (follow across
 * workspaces), show-desktop (minimize-all / restore), workspace
 * duplication and floating-grid arrangement — pure functions; runtime
 * wiring lives in packages/client/src/lib/layout.ts.
 */

export interface ShowDesktopPlan {
  /** Panels to minimize now (empty when restoring). */
  minimize: string[];
  /** Panels to restore now (empty when minimizing). */
  restore: string[];
  /** Restore list to persist after this toggle. */
  nextRestoreList: string[];
}
