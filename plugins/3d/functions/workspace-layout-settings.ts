import type {
  BlenderSceneDocument,
  BlenderWorkspace,
  BlenderWorkspacePreferences,
} from './scene-types';
import { normalizeWorkspaces } from './workspaces';

/**
 * Full Blender workspace layout synced per account: every workspace
 * (editor areas + regions, active area, pin-scene, properties tab,
 * add-on filter), the active workspace, workspace preferences,
 * theme and quick favourites. This is the `serializeLayout` field
 * set plus the layout revision used to tell a scene edited while
 * the panel was closed from a stale scene layout. Studio-light
 * HDR data, status, layout history and panel registry stay
 * scene/session state and are not part of the account layout.
 */
export interface BlenderWorkspaceLayout {
  layoutVersion: number;
  revision: number;
  activeWorkspaceId: string;
  workspaces: BlenderWorkspace[];
  preferences: BlenderWorkspacePreferences;
  theme: { name: string; colors: Record<string, string> };
  quickFavourites: Record<string, string[]>;
  favouritesMode: string;
}

export const BLENDER_WORKSPACE_LAYOUT_MIRROR_KEY = 'dockflow:blender:workspace-layout';

/**
 * Validate/canonicalise an unknown synced/mirrored layout; null
 * when unusable. Canonicalisation runs the same normaliser the
 * scene document uses, so a corrupt or hand-edited copy is clamped
 * to a layout the panel can restore, and a copy with no workspaces
 * never masks a good mirror or overwrites a scene with defaults.
 */
export function parseBlenderWorkspaceLayout(value: unknown): BlenderWorkspaceLayout | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.workspaces) || record.workspaces.length === 0) return null;
  const stub = { workspaces: value } as unknown as BlenderSceneDocument;
  const state = normalizeWorkspaces(stub);
  return {
    layoutVersion: state.layoutVersion,
    revision: state.revision,
    activeWorkspaceId: state.activeWorkspaceId,
    workspaces: state.workspaces,
    preferences: state.preferences,
    theme: state.theme,
    quickFavourites: state.quickFavourites,
    favouritesMode: state.favouritesMode,
  };
}
