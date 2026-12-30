import type { BlenderWorkspaceLayout } from './workspace-layout-settings';

export type WorkspaceLayoutSyncAction =
  'restore' | 'seed' | 'keep-scene' | 'scene-newer' | 'in-sync';

export interface WorkspaceLayoutSyncDecision {
  action: WorkspaceLayoutSyncAction;
  /** Whether scene layout changes write back to the account layout. */
  syncBack: boolean;
}

function contentJson(layout: BlenderWorkspaceLayout): string {
  const { revision: _revision, ...content } = layout;
  return JSON.stringify(content);
}

/**
 * What opening a scene does with the account workspace layout:
 * - restore-on-reopen off: the scene keeps its own layout and the
 *   account layout is frozen (no restore, no write-back) until the
 *   user turns the toggle back on;
 * - no account layout yet: the scene seeds it (migration);
 * - scene layout identical to the account layout: nothing to do;
 * - scene revision ahead of the account copy: the scene was edited
 *   while the panel was closed (e.g. through MCP operators), so it
 *   wins and writes back instead of being rolled back;
 * - otherwise the account layout restores into the scene, so the
 *   workspace the user left follows them across scenes/devices.
 * Revisions are per-scene counters; the comparison only guards the
 * same-scene-edited-elsewhere case, it is not a global clock.
 */
export function decideWorkspaceLayoutSync(input: {
  synced: BlenderWorkspaceLayout | null;
  scene: BlenderWorkspaceLayout | null;
  restoreOnOpen: boolean;
}): WorkspaceLayoutSyncDecision {
  if (!input.restoreOnOpen) return { action: 'keep-scene', syncBack: false };
  if (!input.synced) return { action: 'seed', syncBack: true };
  if (input.scene && contentJson(input.scene) === contentJson(input.synced)) {
    return { action: 'in-sync', syncBack: true };
  }
  if (input.scene && input.scene.revision > input.synced.revision) {
    return { action: 'scene-newer', syncBack: true };
  }
  return { action: 'restore', syncBack: true };
}
