import { parseIllustratorProfileLayers } from './parse-illustrator-profile-layers';
import { parseIllustratorWorkspaceSettings } from './workspace-settings';
import type { IllustratorWorkspaceSettings } from './workspace-settings-types';

const SETTINGS_FIELDS = [
  'presetId',
  'custom',
  'shortcuts',
  'preferences',
  'toolbarColumns',
  'toolsMode',
  'profileLayers',
];

/**
 * Parse an exported Illustrator profile file junk-tolerantly:
 * versioned `{kind, version, name, settings, layers}` documents,
 * and bare synced-settings objects, both normalise through the
 * same validators as the synced record. A wrong kind, an
 * unsupported version, unparseable JSON, or a document carrying no
 * recognised settings field reads as null so the caller can leave
 * the live settings untouched.
 */
export function parseIllustratorProfile(
  json: string,
): { name: string; settings: IllustratorWorkspaceSettings } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    // Unparseable JSON is an invalid profile, not an error: null
    // leaves the live settings untouched (see header).
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (record.kind !== undefined && record.kind !== 'dockflow-illustrator-profile') return null;
  if (record.version !== undefined && record.version !== 1) return null;
  const rawSettings =
    record.settings && typeof record.settings === 'object' && !Array.isArray(record.settings)
      ? (record.settings as Record<string, unknown>)
      : record;
  const hasSettingsField = SETTINGS_FIELDS.some((field) => field in rawSettings);
  const layers = parseIllustratorProfileLayers(record.layers);
  if (!hasSettingsField && layers.length === 0) return null;
  const settings = parseIllustratorWorkspaceSettings(rawSettings);
  if (!settings) return null;
  return {
    name:
      typeof record.name === 'string' && record.name.trim()
        ? record.name.trim().slice(0, 80)
        : 'Illustrator profile',
    settings: {
      ...settings,
      profileLayers: layers.length > 0 ? layers : settings.profileLayers,
    },
  };
}
