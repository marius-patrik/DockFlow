import { normalizePreferencesStrict } from './preferences';
import {
  type CustomWorkspace,
  DEFAULT_SHORTCUTS,
  defaultVectorPreferences,
  type VectorPreferences,
} from './workspace';

/**
 * Illustrator workspace settings synced per account: workspace
 * preset + custom workspaces, keyboard shortcuts, the full
 * preferences catalogue values, toolbar columns and tools mode.
 */
export interface IllustratorWorkspaceSettings {
  presetId: string;
  custom: CustomWorkspace[];
  shortcuts: Record<string, string>;
  preferences: VectorPreferences;
  toolbarColumns: 1 | 2;
  toolsMode: 'basic' | 'advanced';
}

export function defaultIllustratorWorkspaceSettings(): IllustratorWorkspaceSettings {
  return {
    presetId: 'essentials',
    custom: [],
    shortcuts: DEFAULT_SHORTCUTS,
    preferences: defaultVectorPreferences(),
    toolbarColumns: 1,
    toolsMode: 'basic',
  };
}

/** Validate/normalise an unknown synced/mirrored value; null when unusable. */
export function parseIllustratorWorkspaceSettings(
  value: unknown,
): IllustratorWorkspaceSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const defaults = defaultIllustratorWorkspaceSettings();
  const shortcuts: Record<string, string> = { ...defaults.shortcuts };
  if (
    record.shortcuts &&
    typeof record.shortcuts === 'object' &&
    !Array.isArray(record.shortcuts)
  ) {
    for (const [command, key] of Object.entries(record.shortcuts)) {
      if (typeof key === 'string') shortcuts[command] = key;
    }
  }
  return {
    presetId:
      typeof record.presetId === 'string' && record.presetId ? record.presetId : defaults.presetId,
    custom: Array.isArray(record.custom) ? (record.custom as CustomWorkspace[]) : [],
    shortcuts,
    preferences: normalizePreferencesStrict(record.preferences),
    toolbarColumns: record.toolbarColumns === 2 ? 2 : 1,
    toolsMode: record.toolsMode === 'advanced' ? 'advanced' : 'basic',
  };
}
