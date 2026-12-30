import { parseIllustratorCustomWorkspaces } from './parse-illustrator-custom-workspaces';
import { parseIllustratorProfileLayers } from './parse-illustrator-profile-layers';
import { parseIllustratorShortcuts } from './parse-illustrator-shortcuts';
import { normalizePreferencesStrict } from './preferences';
import { DEFAULT_SHORTCUTS, defaultVectorPreferences } from './workspace';
import type { IllustratorWorkspaceSettings } from './workspace-settings-types';

export type {
  IllustratorProfileLayer,
  IllustratorProfileLayerScope,
  IllustratorWorkspaceSettings,
} from './workspace-settings-types';

export function defaultIllustratorWorkspaceSettings(): IllustratorWorkspaceSettings {
  return {
    presetId: 'essentials',
    custom: [],
    shortcuts: DEFAULT_SHORTCUTS,
    preferences: defaultVectorPreferences(),
    toolbarColumns: 1,
    toolsMode: 'basic',
    profileLayers: [],
  };
}

/**
 * Validate/normalise an unknown synced/mirrored value; null when
 * unusable. Records synced before profile layers existed parse
 * with an empty stack.
 */
export function parseIllustratorWorkspaceSettings(
  value: unknown,
): IllustratorWorkspaceSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const defaults = defaultIllustratorWorkspaceSettings();
  return {
    presetId:
      typeof record.presetId === 'string' && record.presetId ? record.presetId : defaults.presetId,
    custom: parseIllustratorCustomWorkspaces(record.custom),
    shortcuts: { ...defaults.shortcuts, ...parseIllustratorShortcuts(record.shortcuts) },
    preferences: normalizePreferencesStrict(record.preferences),
    toolbarColumns: record.toolbarColumns === 2 ? 2 : 1,
    toolsMode: record.toolsMode === 'advanced' ? 'advanced' : 'basic',
    profileLayers: parseIllustratorProfileLayers(record.profileLayers),
  };
}
