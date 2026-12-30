import { parseIllustratorCustomWorkspaces } from './parse-illustrator-custom-workspaces';
import { parseIllustratorPreferencesPatch } from './parse-illustrator-preferences-patch';
import { parseIllustratorShortcuts } from './parse-illustrator-shortcuts';
import type { IllustratorWorkspaceSettingsPatch } from './workspace-settings-types';

/** Validate/normalise one partial settings patch; junk fields drop. */
export function parseIllustratorWorkspaceSettingsPatch(
  value: unknown,
): IllustratorWorkspaceSettingsPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const patch: IllustratorWorkspaceSettingsPatch = {};
  if (typeof record.presetId === 'string' && record.presetId) {
    patch.presetId = record.presetId.slice(0, 80);
  }
  if (Array.isArray(record.custom)) {
    patch.custom = parseIllustratorCustomWorkspaces(record.custom);
  }
  if (
    record.shortcuts &&
    typeof record.shortcuts === 'object' &&
    !Array.isArray(record.shortcuts)
  ) {
    patch.shortcuts = parseIllustratorShortcuts(record.shortcuts);
  }
  if (
    record.preferences &&
    typeof record.preferences === 'object' &&
    !Array.isArray(record.preferences)
  ) {
    const preferences = parseIllustratorPreferencesPatch(record.preferences);
    if (Object.keys(preferences).length > 0) patch.preferences = preferences;
  }
  if (record.toolbarColumns === 1 || record.toolbarColumns === 2) {
    patch.toolbarColumns = record.toolbarColumns;
  }
  if (record.toolsMode === 'basic' || record.toolsMode === 'advanced') {
    patch.toolsMode = record.toolsMode;
  }
  return patch;
}
