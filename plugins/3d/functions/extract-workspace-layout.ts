import type { BlenderSceneDocument } from './scene-types';
import {
  type BlenderWorkspaceLayout,
  parseBlenderWorkspaceLayout,
} from './workspace-layout-settings';

/**
 * The account-layout form of a scene document's workspace state,
 * or null when the scene carries no workspace state yet (a fresh
 * scene renders the built-in layouts). Extraction canonicalises
 * through the same parser as the synced record, so scene and
 * account copies compare like for like, and scene-only state
 * (studio lights, status, history, panels) never leaks into the
 * account layout.
 */
export function extractWorkspaceLayout(
  document: BlenderSceneDocument,
): BlenderWorkspaceLayout | null {
  if (!document.workspaces) return null;
  return parseBlenderWorkspaceLayout(document.workspaces);
}
