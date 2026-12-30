import type {
  IllustratorProfileLayer,
  IllustratorProfileLayerScope,
  IllustratorWorkspaceSettings,
  IllustratorWorkspaceSettingsPatch,
} from './workspace-settings-types';

/**
 * Capture the live settings as a new named profile layer. The
 * scope chooses what the layer carries — everything, or only
 * preferences / shortcuts / workspace layout — so layers stack
 * meaningfully instead of each being a full snapshot. The id is a
 * slug of the name, made unique against the existing stack.
 */
export function illustratorProfileLayerFromSettings(
  settings: IllustratorWorkspaceSettings,
  name: string,
  scope: IllustratorProfileLayerScope,
  existing: IllustratorProfileLayer[],
): IllustratorProfileLayer {
  const patch: IllustratorWorkspaceSettingsPatch = {};
  if (scope === 'all' || scope === 'workspace') {
    patch.presetId = settings.presetId;
    patch.custom = structuredClone(settings.custom);
    patch.toolbarColumns = settings.toolbarColumns;
    patch.toolsMode = settings.toolsMode;
  }
  if (scope === 'all' || scope === 'shortcuts') {
    patch.shortcuts = { ...settings.shortcuts };
  }
  if (scope === 'all' || scope === 'preferences') {
    patch.preferences = structuredClone(settings.preferences);
  }
  const trimmed = name.trim().slice(0, 80) || 'Profile layer';
  const slug =
    trimmed
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'profile-layer';
  const usedIds = new Set(existing.map((layer) => layer.id));
  let id = slug;
  for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${slug}-${suffix}`;
  return { id, name: trimmed, enabled: true, settings: patch };
}
