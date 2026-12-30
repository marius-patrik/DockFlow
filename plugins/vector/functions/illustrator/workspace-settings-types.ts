import type { CustomWorkspace, VectorPreferences } from './workspace';

/**
 * Illustrator workspace settings synced per account: workspace
 * preset + custom workspaces, keyboard shortcuts, the full
 * preferences catalogue values, toolbar columns and tools mode.
 *
 * Profile layers ride the same synced record: an ordered list of
 * named partial settings patches. The list order is the stack —
 * applying the stack merges enabled layers in order, later layers
 * overriding earlier ones field by field (preferences per section
 * field, shortcuts per command, custom workspaces per id). The
 * whole record (live settings + layer stack) exports to and
 * imports from a versioned JSON profile file. A general
 * theme-stack layer kind would need manifest, managed-key and
 * folder-format churn across every profile, so the Illustrator
 * stack lives in its own synced record instead.
 */
export type IllustratorPreferencesPatch = {
  [Section in keyof VectorPreferences]?: Partial<VectorPreferences[Section]>;
};

/** Partial workspace settings: only the fields present override. */
export interface IllustratorWorkspaceSettingsPatch {
  presetId?: string;
  custom?: CustomWorkspace[];
  shortcuts?: Record<string, string>;
  preferences?: IllustratorPreferencesPatch;
  toolbarColumns?: 1 | 2;
  toolsMode?: 'basic' | 'advanced';
}

/** One named, stackable profile layer in the synced record. */
export interface IllustratorProfileLayer {
  id: string;
  name: string;
  enabled: boolean;
  settings: IllustratorWorkspaceSettingsPatch;
}

/** What a layer saved from the live settings captures. */
export type IllustratorProfileLayerScope = 'all' | 'preferences' | 'shortcuts' | 'workspace';

export interface IllustratorWorkspaceSettings {
  presetId: string;
  custom: CustomWorkspace[];
  shortcuts: Record<string, string>;
  preferences: VectorPreferences;
  toolbarColumns: 1 | 2;
  toolsMode: 'basic' | 'advanced';
  profileLayers: IllustratorProfileLayer[];
}
