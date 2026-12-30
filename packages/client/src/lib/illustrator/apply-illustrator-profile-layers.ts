import { normalizePreferencesStrict } from './preferences';
import type {
  IllustratorProfileLayer,
  IllustratorWorkspaceSettings,
} from './workspace-settings-types';

/**
 * Apply the profile-layer stack over the live settings: enabled
 * layers merge in list order, later layers overriding earlier
 * ones — preset/toolbar/tools-mode replace, shortcuts merge per
 * command, preferences merge per section field, custom workspaces
 * merge per id (a later workspace replaces the same id in place,
 * new ids append). The layer list itself carries through, so the
 * stack stays editable and re-appliable after an apply. Applying
 * the same stack to its own result is a fixed point.
 */
export function applyIllustratorProfileLayers(
  base: IllustratorWorkspaceSettings,
  layers: IllustratorProfileLayer[] = base.profileLayers,
): IllustratorWorkspaceSettings {
  let next: IllustratorWorkspaceSettings = {
    ...base,
    custom: [...base.custom],
    shortcuts: { ...base.shortcuts },
    preferences: normalizePreferencesStrict(base.preferences),
  };
  for (const layer of layers) {
    if (!layer.enabled) continue;
    const patch = layer.settings;
    const custom = [...next.custom];
    for (const workspace of patch.custom ?? []) {
      const index = custom.findIndex((entry) => entry.id === workspace.id);
      if (index >= 0) custom[index] = workspace;
      else custom.push(workspace);
    }
    const preferences = { ...next.preferences } as Record<string, Record<string, unknown>>;
    for (const [section, fields] of Object.entries(patch.preferences ?? {})) {
      preferences[section] = { ...preferences[section], ...fields };
    }
    next = {
      ...next,
      presetId: patch.presetId ?? next.presetId,
      custom,
      shortcuts: { ...next.shortcuts, ...patch.shortcuts },
      preferences: normalizePreferencesStrict(preferences),
      toolbarColumns: patch.toolbarColumns ?? next.toolbarColumns,
      toolsMode: patch.toolsMode ?? next.toolsMode,
    };
  }
  return next;
}
